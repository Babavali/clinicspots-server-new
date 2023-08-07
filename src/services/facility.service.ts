import { container } from "../loaders/container";
import _, { lowerCase, toLower } from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import { Specialization } from "../entity/specialization.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
import {
  Faq,
  CategoryFaq,
  Tag,
  Slug,
  Cost,
  Page,
  Facility,
  ServiceProvider,
  State,
  City,
} from "../entity";
enum facilityTypes {
  HOSPITAL = "Hospital",
  CLINIC = "Clinic",
}
import Logger from "../loaders/logger";
import { PageOptionsDto } from "../dtos";
import { FACILITYLISTINGTYPE } from "../utils/listingType.util";
import { Rating } from "../utils/rating.enum";
import { getCanonicalUrl } from "../utils/canonical.util";
import { NotFound } from "../exceptions";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { Review } from "../entity/review.entity";
import { REVIEW_ENTITY_TYPE } from "../utils/enums/facilityType.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import {
  CITY_NAME,
  COUNTRY_ID,
  COUNTRY_NAME,
} from "../utils/enums/location.enum";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
class FacilityService {
  protected facilityRepo = container.cradle.facilityRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected countryRepo = container.cradle.countryRepository;
  protected costRepo = container.cradle.costRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected areaRepo = container.cradle.areaRepo;
  protected specializationRepo = container.cradle.specializationRepo;
  protected internalLinking = container.cradle.internalLinking;

  /** Profile */

  async addReview(facilitySlug: string, body: Review) {
    try {
      const facility: Slug = await this.slugRepo.getSlugBySlug(facilitySlug);
      if (
        body.rating === Rating.ONE ||
        body.rating === Rating.TWO ||
        body.rating === Rating.THREE ||
        body.rating === Rating.FOUR ||
        body.rating === Rating.FIVE
      ) {
        await this.facilityRepo.addReview(facility.sluggable_id, body);
      }
      return true;
    } catch (error) {
      throw error;
    }
  }

  async facilityDoctorsListing(
    facilityType: string,
    customPage: Page,
    xPublicUrl: string,
    facilitySlug: string,
    categorySlug: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const metaData: {
        doctor_text: string;
        facility_text: string;
      } = { doctor_text: "", facility_text: "" };
      let categoryObj: {
        id: number;
        name: string;
        slug: string;
      } = {
        id: 0,
        name: "",
        slug: "",
      };
      if (categorySlug) {
        categoryObj = await this.categoryRepo.getCategoryBySlug(categorySlug);
        categoryObj.slug = await this.slugRepo.getSlugBySlug(categorySlug);
      }

      const facility: Slug = await this.slugRepo.getSlugBySlug(facilitySlug);

      const doctors: any = await this.facilityRepo.getDoctorsOfFacilityProfile(
        facility.sluggable_id,
        categoryObj,
        pageOptionsDto
      );

      doctors.data = doctors.data.map((obj) => {
        return {
          ..._.omit(obj, [
            "id",
            "first_name",
            "last_name",
            "specializations",
            "educations",
            "on_call",
            "visiting_hours",
            "availability",
          ]),
          specializations: _.uniq(obj?.specializations).join(),
          educations: _.uniq(obj?.educations).join(),
          on_call: obj.on_call === 1 ? true : false,
          visiting_hours: obj?.visiting_hours?.display,
          availability: this.getAvailabilityAttribute(obj?.visiting_hours),
          full_name: `Dr. ${obj?.first_name} ${obj?.last_name}`.trim(),
          url: `/doctor/${obj?.slug}`,
          display_picture: obj.media
            ? {
                url: getImageUrl(obj?.media, "facility_profile_desktop"),
                alt_text: `${obj?.first_name}'s profile picture`,
              }
            : {},
        };
      });

      const facilityData = await this.getProfileForDoctorsListing(
        customPage,
        facilitySlug
      );

      if (facilityData?.type !== facilityType) {
        throw new NotFound("Facility type incorrect");
      }

      doctors?.data.map(async (doctor: any) => {
        doctor.experience = _.uniqBy(
          doctor?.experience,
          (obj: {
            role: string;
            organization: string;
            started_at: string;
            ended_at: string;
          }) => obj.organization
        ).map((experience) => {
          return {
            role: experience.role,
            organization: experience.organization,
            started_at: experience.started_at,
            ended_at: experience.ended_at,
          };
        });
        doctor.specializations = doctor?.specializations?.split(",");
        doctor.educations = doctor?.educations?.split(",");
        doctor.experience = this.getDoctorExperience(doctor?.start_year);
        doctor.ratings = await this.getDoctorRatings(doctor?.id);
      });

      metaData.doctor_text = categorySlug
        ? `${categoryObj?.name} Doctor`
        : `Doctor`;
      metaData.facility_text = facilityData?.area
        ? `${facilityData?.name}, ${facilityData?.area?.name}, ${facilityData?.city?.name}`
        : `${facilityData?.name}, ${facilityData?.city?.name}`;
      const doctorsNameArray: string[] = [];
      doctors?.data.forEach((doctor: { full_name: string }) => {
        doctorsNameArray.push(doctor?.full_name);
      });
      const country: {
        id: number;
      } = await this.countryRepo.getCountryByCityId(facilityData?.city?.id);

      return {
        facility: facilityData,
        doctors,
        current_category: categorySlug ? categoryObj?.name : "All",
        title: customPage?.title
          ? customPage.title
          : `${metaData.doctor_text} List of ${metaData?.facility_text} - Appointments, Timings & Consultation Fee | ClinicSpots`,
        description: customPage?.description
          ? customPage?.description
          : `${metaData.doctor_text} List of ${
              metaData.facility_text
            } - ${doctorsNameArray.join(", ")}`,
        robots: this.getRobotsOfFacilityDoctorListing(customPage),
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        page_heading: `${metaData.doctor_text} List of ${metaData?.facility_text}`,
        breadcrumbs: await this.getBreadCrumbsOfFacilityDoctorListing(
          facilityData,
          categoryObj
        ),
        categories: await this.getCategoriesOfFacility(facilityData),
        lead_form_source: {
          source: `${metaData?.doctor_text} ${metaData?.facility_text}`,
          service: null,
          specialization: null,
        },
        nearby_facilities: await this.getNearbyFacilitiesOfProfile(
          facilityData
        ),
        location_based_links: await this.getLocationBasedLinksForProfile(
          country?.id,
          facilityData?.type
        ),
        category_based_links: await this.getCategoryLinks(
          facilityData?.city?.id
        ),
        specialization_based_links:
          await this.getSpecializationLinksByLocationOfProfile(
            facilityData?.city?.id
          ),
      };
    } catch (error) {
      throw error;
    }
  }

  async getDoctorRatings(doctorId: number) {
    try {
      let ratings:
        | {
            average_rating: string;
            rating_count: string;
          }
        | undefined = await getQueryManager()
        .createQueryBuilder(Review, "review")
        .select([
          "ROUND(AVG(review.rating),1) AS average_rating",
          "COUNT(review.id) AS rating_count",
        ])
        .where("review.entity_id = :doctorId AND review.entity_type = :type", {
          doctorId,
          type: REVIEW_ENTITY_TYPE.DOCTOR,
        })
        .getRawOne();
      let result: {
        average_rating: number;
        rating_count: number;
      } = {
        average_rating: 0,
        rating_count: 0,
      };
      result.average_rating =
        ratings?.average_rating && !isNaN(parseFloat(ratings.average_rating))
          ? parseFloat(ratings.average_rating)
          : 0;
      result.rating_count =
        ratings?.rating_count && !isNaN(parseInt(ratings.rating_count))
          ? parseInt(ratings.rating_count)
          : 0;
      return ratings;
    } catch (error) {
      throw error;
    }
  }

  async getCategoriesOfFacility(facility: {
    id: number;
    name: string;
    type: string;
    slug: string;
  }) {
    try {
      const lowerCaseFacilityType: string = facility?.type.toLowerCase();
      const categories: {
        slug: string;
        name: string;
      }[] = await this.facilityRepo.getCategoriesOfFacility(facility);

      const categoriesArray: LooseObject = {};
      categoriesArray[
        "All"
      ] = `/${lowerCaseFacilityType}/${facility?.slug}/doctors`;
      categories.map((category) => {
        categoriesArray[
          category.name
        ] = `/${lowerCaseFacilityType}/${facility?.slug}/doctors/${category?.slug}`;
      });
      return categoriesArray;
    } catch (error) {
      throw error;
    }
  }

  async getBreadCrumbsOfFacilityDoctorListing(
    facility: {
      name: string;
      type: string;
      slug: string;
      city: any;
    },
    category: { name: string; slug: string }
  ) {
    try {
      const facility_type_slug: string =
        facility.type === "Hospital" ? "/hospital" : "/clinic";
      const breadcrumbs: {
        [x: string]: string;
      } = {
        Home: "/",
        [`${facility.type}s`]: `${facility_type_slug}s`,
        [facility?.city
          ?.name]: `${facility_type_slug}s/${facility?.city?.slug}`,
        [facility?.name]: `${facility_type_slug}/${facility?.slug}`,
      };
      if (!category) {
        breadcrumbs[
          "Doctors"
        ] = `${facility_type_slug}/${facility.slug}/doctors`;
      }
      if (category.name) {
        breadcrumbs[
          "Doctors"
        ] = `${facility_type_slug}/${facility.slug}/doctors`;
        breadcrumbs[
          category.name
        ] = `${facility_type_slug}/${facility.slug}/doctors/${category?.slug}`;
      }
      return breadcrumbs;
    } catch (error) {
      throw error;
    }
  }

  getRobotsOfFacilityDoctorListing(customPage: Page) {
    try {
      if (process.env.NODE_ENV !== "production") {
        return "nofollow, noindex";
      }
      if (customPage?.meta_data?.robots) {
        return customPage.meta_data.robots;
      }

      return "follow, index";
    } catch (error) {
      throw error;
    }
  }

  async getProfileForDoctorsListing(page: Page, facilitySlug: string) {
    try {
      const facility = await this.facilityRepo.getProfileForDoctorsListing(
        page,
        facilitySlug
      );
      const Logo = _.uniqBy(
        facility?.media,
        (obj: { name: string; purpose: string }) => obj.name
      ).filter((obj) => {
        return obj.purpose === "logo";
      });

      facility.accreditations = facility?.accreditations?.filter(
        (obj: { name: string }) => {
          return obj.name;
        }
      );

      facility.accreditations = _.uniqBy(
        facility?.accreditations,
        (obj: {
          name: string;
          url: string;
          abbreviation: string;
          media: string;
        }) => obj.name
      ).map((accreditations) => {
        return {
          url: accreditations.url,
          abbreviation: accreditations.abbreviation,
          name: accreditations.name,
          media: accreditations.media,
        };
      });

      facility.logo =
        Logo.length > 0
          ? {
              url: getImageUrl(Logo?.[0]?.name, "facility_profile_desktop"),
              alt_text: `${facility.name}'s logo`,
            }
          : {};
      const citySlug: Slug = await this.slugRepo.getSlugOfCity(
        facility?.city_id
      );
      const areaSlug: Slug = await this.slugRepo.getSlugOfArea(
        facility?.area_id
      );
      return {
        id: facility?.id,
        name: facility?.name,
        type: facility?.type,
        slug: facility?.slug || null,
        url:
          facility?.type && facility?.slug && facility?.status_id == 1
            ? "/" + lowerCase(facility?.type) + "/" + facility?.slug
            : null,
        logo: facility.logo,
        established_in: facility?.established_in,
        accreditations: facility?.accreditations,
        calling_number: facility?.phone || null,
        beds: facility?.beds || 0,
        ambulance: facility?.ambulance || 0,
        doctors_count: parseInt(facility?.doctors_count, 10),
        open_status: facility?.meta_data?.["24x7"] ? "Open 24x7" : "Closed",
        city: facility?.city_name
          ? {
              id: facility?.city_id,
              name: facility?.city_name,
              slug: citySlug?.slug,
            }
          : null,
        area: facility?.area?.name
          ? {
              name: facility?.area?.name,
              slug: areaSlug?.slug,
              nearby_localities: facility?.area?.meta_data?.nearby_localities,
            }
          : null,
      };
    } catch (error) {
      throw error;
    }
  }

  getDoctorExperience(start_year: number) {
    const experienceYear: number = new Date().getFullYear() - start_year;
    return experienceYear > 1
      ? `${experienceYear} years of experience`
      : `${experienceYear} year of experience`;
  }

  async profile(
    facilityType: string,
    customPage: Page,
    xPublicUrl: string,
    facilitySlug: string
  ) {
    try {
      const facility = await this.facilityRepo.profile(
        customPage,
        facilitySlug
      );
      if (!facility?.id) {
        throw new NotFound("Facility not found");
      }
      if (facility?.status_id !== 1) {
        throw new NotFound("Facility not published");
      }
      if (facility?.type !== facilityType) {
        throw new NotFound("Facility type incorrect");
      }
      facility.patient_stories = facility?.patient_stories?.filter(
        (obj: { title: string }) => {
          return obj.title;
        }
      );

      facility.payment_methods = _.compact(
        _.uniq(
          facility?.payment_methods?.map((obj: { method: string }) => {
            return obj.method;
          })
        )
      );

      facility.accreditations = facility?.accreditations?.filter(
        (obj: { name: string }) => {
          return obj.name;
        }
      );

      facility.accreditations = _.uniqBy(
        facility?.accreditations,
        (obj: {
          name: string;
          url: string;
          abbreviation: string;
          media: string;
        }) => obj.name
      ).map((accreditations) => {
        return {
          url: accreditations.url,
          abbreviation: accreditations.abbreviation,
          name: accreditations.name,
          media: accreditations.media,
        };
      });

      facility.patientStories = _.uniqBy(
        facility?.patient_stories,
        (obj: { title: string; url: string; description: string }) => obj.title
      ).map((stories) => {
        if (stories.url || stories.title || stories.description)
          return {
            url: stories.url,
            title: stories.title,
            description: stories.description,
          };
      });

      const Logo = _.uniqBy(
        facility?.media,
        (obj: { name: string; purpose: string }) => obj.name
      ).filter((obj) => {
        return obj.purpose === "logo";
      });

      facility.logo =
        Logo.length > 0
          ? {
              url: getImageUrl(Logo?.[0]?.name, "facility_profile_desktop"),
              alt_text: `${facility.name}'s logo`,
            }
          : {};

      facility.media = _.uniqBy(
        facility?.media,
        (obj: { name: string; purpose: string }) => obj.name
      )
        .filter((obj) => {
          return obj.purpose !== "logo" && obj.purpose != null;
        })
        .map((media) => {
          return {
            url: getImageUrl(media?.name, "facility_images"),
            alt_text: `${facility?.name}'s Images`,
          };
        });

      const cityName: string = facility?.city_name;
      const citySlug: Slug = await this.slugRepo.getSlugOfCity(
        facility?.city_id
      );
      const areaSlug: Slug = await this.slugRepo.getSlugOfArea(
        facility?.area_id
      );
      const areaName: string = facility?.area?.name;
      const reviews: {
        reviews: Review[];
      } = await this.facilityRepo.getFacilityReviews(facility?.id);

      const result = {
        id: facility?.id,
        name: facility?.name,
        type: facility?.type,
        slug: facility?.slug || null,
        url:
          facility?.type && facility?.slug && facility?.status_id == 1
            ? "/" + lowerCase(facility?.type) + "/" + facility?.slug
            : null,
        about: facility?.about || "",
        logo: facility.logo,
        facility_images: facility?.media || [],
        established_in: facility?.established_in,
        calling_number: facility?.phone || null,
        website: facility?.website,
        beds: facility?.beds,
        ambulance: facility?.ambulance,
        surrounding: facility?.surrounding,
        main_content: facility?.main_content,
        full_address: this.getFullAddressLine(
          facility?.address_line,
          facility?.additional_address_line,
          facility?.landmark
        ),
        doctors_count: parseInt(facility?.doctors_count, 10),
        achievements: [],
        map_link:
          facility?.latitude && facility?.longitude
            ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility?.latitude},${facility?.longitude}`
            : null,
        doctor_listing_url:
          facility?.type && facility?.slug && facility?.status_id == 1
            ? "/" +
              lowerCase(facility?.type) +
              "/" +
              facility?.slug +
              "/doctors"
            : null,
        payment_methods: facility?.payment_methods || [],
        accreditations: facility?.accreditations,
        patient_stories: facility?.patientStories,
        "24x7": facility?.meta_data?.["24x7"] ? true : false,
        open_hours: {},
        city: facility?.city_name
          ? {
              name: facility?.city_name,
              slug: citySlug?.slug,
            }
          : null,
        area: facility?.area?.name
          ? {
              name: facility?.area?.name,
              slug: areaSlug?.slug,
              nearby_localities: facility?.area?.meta_data?.nearby_localities,
            }
          : null,
        amenities: (await this.getFacilityAmenity(facility?.id)) || [],
        specializations: await this.facilityRepo.getSpecializationsOfProfile(
          facility?.id
        ),
        doctors: await this.getDoctorsOfProfile(facility?.id),
        nearby_facilities: await this.getNearbyFacilitiesOfProfile(facility),
        location_based_links: await this.getLocationBasedLinksForProfile(
          facility?.country_id,
          facility?.type
        ),
        category_based_links: await this.getCategoryLinks(facility?.city_id),
        specialization_based_links:
          await this.getSpecializationLinksByLocationOfProfile(
            facility?.city_id
          ),
        categories: await this.getDoctorCategoryLinks(facility),
        ratings: await this.facilityRepo.getFacilityRatings(facility?.id),
        reviews: reviews?.reviews?.length > 0 ? reviews.reviews : null,
      };
      const accreditations = [
        ..._.map(facility?.accreditations, "abbreviation"),
      ];

      const breadcrumbs: {
        [x: string]: string;
      } = this.getBreadcrumbsOfProfile({
        facilityType: facility?.type,
        countryName: facility?.country_name,
        cityName: facility?.city_name,
        citySlug: citySlug?.slug!,
        facilityName: facility?.name,
        facilitySlug: facility?.slug,
      });

      const title: string = customPage?.title
        ? customPage?.title
        : areaName
        ? `${facility?.name} in ${areaName}, ${cityName} | ClinicSpots`
        : `${facility?.name} in ${cityName} | ClinicSpots`;

      const description: string = customPage?.description
        ? customPage?.description
        : `${facility?.name}, is a super specialty${
            accreditations.length > 1
              ? " " +
                accreditations.slice(0, -1).join(",") +
                " and " +
                accreditations.slice(-1)
              : accreditations.join(",")
          } ${
            accreditations.length > 0
              ? `accredited hospital in ${cityName}`
              : `hospital in ${cityName}`
          }, ${facility?.country_name}. Since its establishment${
            facility?.established_in ? ` in ${facility.established_in}` : ""
          }, ${
            facility?.name
          } has ensured top-notch quality care. Book your appointment online today on your journey towards recovery and experience outstanding medical treatment at ${
            facility?.name
          }.`;

      const leadFormSourceOfProfile: {
        source: string;
        service: string | null;
        specialization: string | null;
      } = this.leadFormSourceOfProfile(facility);

      return {
        facility: result,
        faqs: this.getRelatedFaqs(facility?.meta_data?.faqs),
        breadcrumbs,
        title,
        description,
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        lead_form_source: leadFormSourceOfProfile,
      };
    } catch (error) {
      throw error;
    }
  }

  async getSpecializationLinksByLocationOfProfile(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        logCacheHit(
          ENTITY.FACILITY,
          this.getSpecializationLinksByLocationOfProfile.name
        );
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(
          ENTITY.FACILITY,
          this.getSpecializationLinksByLocationOfProfile.name
        );
        const result: {
          label: string;
          links: LooseObject;
        } = {
          label: "Other Searched Doctor Specializations",
          links: {},
        };
        const country: {
          country_id: number;
          city_name: string;
          slug: string;
        } = await this.locationRepo.getCityById(cityId);

        const categories: {
          id: number;
        }[] = await this.categoryRepo.getHubCategories();
        console.log(categories);

        const categoryIds: number[] = categories?.map((category) => {
          return category.id;
        });

        let specIds: number[] = [];
        for (let index = 0; index < categoryIds.length; index++) {
          const element = categoryIds[index];
          specIds.push(
            ...(await this.categoryRepo.getCategorySpecializationIds(element))
          );
        }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const specializations: {
          name: string;
          slug: string;
        }[] =
          await this.specializationRepo.getSpecializationLinksByLocationOfProfile(
            cityId,
            specIds
          );

        specializations.forEach((specialization) => {
          result.links[
            `${specialization?.name}s in ${country?.city_name}`
          ] = `/${specialization.slug}/${country?.slug}`;
        });
        await redisClient.set(
          `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getCategoryLinks(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.getCategoryLinks.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.getCategoryLinks.name);
        const result: {
          label: string;
          links: LooseObject;
        } = {
          label: "Other Searched Category Hospitals",
          links: {},
        };
        const country: {
          country_id: number;
          city_name: string;
          slug: string;
        } = await this.locationRepo.getCityById(cityId);

        const categories: {
          id: number;
        }[] = await this.categoryRepo.getHubCategories();

        const categoryIds = categories?.map((category) => {
          return category.id;
        });

        let specIds: number[] = [];
        for (let index = 0; index < categoryIds.length; index++) {
          const element = categoryIds[index];
          specIds.push(
            ...(await this.categoryRepo.getCategorySpecializationIds(element))
          );
        }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const categoriesArr: {
          name: string;
          slug: string;
        }[] = await this.categoryRepo.getCategoryLinks(
          cityId,
          specIds,
          categoryIds
        );

        categoriesArr.forEach((facility) => {
          result.links[
            `${facility?.name} Hospitals in ${country?.city_name}`
          ] = `/hospitals/${facility.slug}/${country?.slug}`;
        });
        await redisClient.set(
          `${REDIS_KEYS.CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getLocationBasedLinksForProfile(country: number, type: string) {
    try {
      const result: {
        label: string;
        links: LooseObject;
      } = {
        label: "Other Searched Cities",
        links: {},
      };
      if (!country || country === COUNTRY_ID.INDIA) {
        result.links[`${_.startCase(type)}s in Mumbai`] = `/${_.toLower(
          type
        )}s/mumbai`;
        result.links[`${_.startCase(type)}s in Delhi`] = `/${_.toLower(
          type
        )}s/delhi`;
        result.links[`${_.startCase(type)}s in Bangalore`] = `/${_.toLower(
          type
        )}s/bangalore`;
        result.links[`${_.startCase(type)}s in Chennai`] = `/${_.toLower(
          type
        )}s/chennai`;
        result.links[`${_.startCase(type)}s in Hyderabad`] = `/${_.toLower(
          type
        )}s/hyderabad`;
        result.links[`${_.startCase(type)}s in Pune`] = `/${_.toLower(
          type
        )}s/pune`;
        result.links[`${_.startCase(type)}s in Ahmedabad`] = `/${_.toLower(
          type
        )}s/ahmedabad`;
        result.links[`${_.startCase(type)}s in Kolkata`] = `/${_.toLower(
          type
        )}s/kolkata`;
        result.links[`${_.startCase(type)}s in Noida`] = `/${_.toLower(
          type
        )}s/noida`;
        result.links[`${_.startCase(type)}s in Gurgaon`] = `/${_.toLower(
          type
        )}s/gurgaon`;
      } else if (country && country === COUNTRY_ID.TURKEY) {
        result.links[`${_.startCase(type)}s in Istanbul`] = `/${_.toLower(
          type
        )}s/istanbul`;
        result.links[`${_.startCase(type)}s in Ankara`] = `/${_.toLower(
          type
        )}s/ankara`;
        result.links[`${_.startCase(type)}s in Antalya`] = `/${_.toLower(
          type
        )}s/antalya`;
        result.links[`${_.startCase(type)}s in Bursa`] = `/${_.toLower(
          type
        )}s/bursa`;
        result.links[`${_.startCase(type)}s in Izmir`] = `/${_.toLower(
          type
        )}s/izmir`;
      } else if (country && country === COUNTRY_ID.THAILAND) {
        result.links[`${_.startCase(type)}s in Bangkok`] = `/${_.toLower(
          type
        )}s/bangkok`;
      } else if (country && country === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
        result.links[`${_.startCase(type)}s in Dubai`] = `/${_.toLower(
          type
        )}s/dubai`;
        result.links[
          `${_.startCase(type)}s in Abu Dhabi`
        ] = `/${type}/abu-dhabi`;
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getFacilityReviews(facilityId: number) {
    try {
      const reviews: {
        reviews: Review[];
      } = await this.facilityRepo.getFacilityReviews(facilityId);
      return reviews?.reviews?.length > 0 ? reviews?.reviews : null;
    } catch (error) {
      throw error;
    }
  }

  getRelatedFaqs(
    faqs: {
      question: string;
      answer: string;
    }[]
  ) {
    try {
      if (faqs) {
        const mappedFaqs: {
          question: string;
          answer: string;
        }[] = faqs.map((faq) => {
          return {
            question: faq.question,
            answer: faq.answer,
          };
        });

        return {
          label: "Related Frequently Asked Questions",
          data: Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [],
        };
      }
      return {
        label: "Related Frequently Asked Questions",
        data: [],
      };
    } catch (error) {
      throw error;
    }
  }

  async getDoctorCategoryLinks(facility: {
    type: string;
    id: number;
    slug: string;
  }) {
    try {
      const lowerCaseFacilityType: string = facility.type.toLowerCase();
      const categories: {
        name: string;
        slug: string;
      }[] = await this.facilityRepo.getDoctorCategoryLinks(facility.id);

      const categoriesArray: LooseObject = {};
      categoriesArray[
        "All"
      ] = `/${lowerCaseFacilityType}/${facility.slug}/doctors`;
      categories.map((category) => {
        categoriesArray[
          category.name
        ] = `/${lowerCaseFacilityType}/${facility.slug}/doctors/${category?.slug}`;
      });
      return categoriesArray;
    } catch (error) {
      throw error;
    }
  }

  async getNearbyFacilitiesOfProfile(facility: {
    id: number;
    type: string;
    city: any;
  }) {
    try {
      const arr: {
        label: string;
        links: LooseObject;
      } = {
        label: `Nearby ${facility?.type}s`,
        links: {},
      };
      let nearbyFacilities:
        | {
            id: number;
            name: string;
            slug: string;
          }[]
        | undefined = await this.facilityRepo.getNearbyFacilitiesOfProfile(
        facility?.type,
        facility?.city?.id
      );

      if (nearbyFacilities) {
        nearbyFacilities = nearbyFacilities.filter(
          (nearbyFacility) => nearbyFacility.id !== facility?.id
        );

        const alreadyPresentIds = new Set<number>();
        const facilities: {
          id: number;
          name: string;
          slug: string;
        }[] = [];
        for (const item of nearbyFacilities) {
          if (!alreadyPresentIds.has(item.id)) {
            alreadyPresentIds.add(item.id);
            facilities.push(item);
          }
        }
        facilities.map((obj) => {
          return (arr.links[obj?.name] = `/${facility?.type.toLowerCase()}/${
            obj.slug
          }`);
        });
      }
      return arr;
    } catch (error) {
      throw error;
    }
  }

  async getDoctorsOfProfile(facilityId: number) {
    try {
      const doctors = await this.facilityRepo.getDoctorsOfProfile(facilityId);

      return doctors.map((obj) => {
        return {
          specializations: _.uniq(obj?.specializations).join(),
          educations: _.uniq(obj?.educations).join(),
          on_call: obj?.on_call === 1 ? true : false,
          visiting_hours: obj?.visiting_hours?.display,
          availability: this.getAvailabilityAttribute(obj?.visiting_hours),
          ..._.omit(obj, [
            "id",
            "first_name",
            "last_name",
            "specializations",
            "educations",
            "on_call",
            "visiting_hours",
            "availability",
          ]),
          full_name: `Dr. ${obj?.first_name} ${obj?.last_name}`.trim(),
          url: `/doctor/${obj?.slug}`,
          display_picture: obj.media
            ? {
                url: getImageUrl(obj?.media, "facility_profile_desktop"),
                alt_text: `${obj?.first_name}'s profile picture`,
              }
            : {},
        };
      });
    } catch (error) {
      throw error;
    }
  }

  convertTime12to24 = (time12h: string) => {
    try {
      if (time12h) {
        const [time, modifier] = time12h?.split(" ");

        let [hours, minutes]: any = time?.split(":");

        if (hours === "12") {
          hours = "00";
        }

        if (modifier === "pm") {
          hours = parseInt(hours, 10) + 12;
        }

        return `${hours}:${minutes}`;
      } else return "";
    } catch (error) {
      throw error;
    }
  };

  find_available_now(times: { visiting_time: string; leaving_time: string }[]) {
    try {
      let flag: boolean = false;
      const now: Date = new Date();
      let last_leaving_time: number = 0;
      let temp_array = {};
      const text = now.toLocaleTimeString();
      const currentTimeIn24hrs: any = this.convertTime12to24(text);
      const currentTimeInMilliSeconds =
        Number(currentTimeIn24hrs.split(":")[0]) * 60 * 60 * 1000 +
        Number(currentTimeIn24hrs.split(":")[1]) * 60 * 1000;
      times.forEach((time) => {
        const vis: any = this.convertTime12to24(time.visiting_time);

        const lea: any = this.convertTime12to24(time.leaving_time);
        const visiting_time =
          Number(vis.split(":")[0]) * 60 * 60 * 1000 +
          Number(vis.split(":")[1]) * 60 * 1000;
        const leaving_time =
          Number(lea.split(":")[0]) * 60 * 60 * 1000 +
          Number(lea.split(":")[1]) * 60 * 1000;

        if (
          visiting_time <= currentTimeInMilliSeconds &&
          currentTimeInMilliSeconds <= leaving_time
        ) {
          temp_array =
            leaving_time - currentTimeInMilliSeconds > 7200000
              ? {
                  message: "Available Now",
                }
              : {
                  message: `Available till ${time.leaving_time}`,
                };
          flag = true;
        }
        last_leaving_time =
          leaving_time > last_leaving_time ? leaving_time : last_leaving_time;
      });
      if (!flag) {
        temp_array =
          currentTimeInMilliSeconds > last_leaving_time
            ? {
                message: "Visits next on",
              }
            : {
                message: "Available today",
                time: times,
              };
      }

      return temp_array;
    } catch (error) {
      throw error;
    }
  }

  getAvailabilityAttribute(visiting_hours: any) {
    try {
      let result = {};
      if (visiting_hours?.available) {
        const todayDate = new Date();
        /** For sorting open hours in order */
        const days: any = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ]; // Defining the order of days in a week
        const todayDay = days[todayDate.getDay()];
        let flag = true;

        if (visiting_hours.available[todayDay]) {
          const result: any = this.find_available_now(
            visiting_hours.available[todayDay]
          );
          if (result.message == "Visits next on") {
            flag = false;
          }
        }
        let daysNew = [];
        if (!visiting_hours.available[todayDay] || flag == false) {
          daysNew = daysNew.concat(
            days.slice(todayDate.getDay() + 1, days.length),
            days.slice(0, todayDate.getDay())
          );

          for (let i = 0; i < daysNew.length; i++) {
            if (visiting_hours.available[daysNew[i]]) {
              result = {
                message: "Next available - " + daysNew[i],
                time: visiting_hours.available[daysNew[i]],
              };
              break;
            }
          }
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  leadFormSourceOfProfile(facility: { city_name: string; slug: string }) {
    try {
      const lead_form_source: {
        source: string;
        service: null;
        specialization: null;
      } = {
        source: "",
        service: null,
        specialization: null,
      };
      lead_form_source.source = `${facility.city_name}-${facility.slug}`;

      return lead_form_source;
    } catch (error) {
      throw error;
    }
  }

  getBreadcrumbsOfProfile({
    facilityType,
    countryName,
    cityName,
    citySlug,
    facilityName,
    facilitySlug,
  }: {
    [key: string]: string;
  }) {
    try {
      const breadcrumbs: LooseObject = {
        Home: "/",
      };
      if (facilityType === facilityTypes.CLINIC) {
        breadcrumbs[facilityTypes.CLINIC] =
          countryName === "India"
            ? "/clinics"
            : `/clinics/${toLower(countryName)}`;
        if (cityName) {
          breadcrumbs[cityName] = `/clinics/${citySlug}`;
        } else {
          null;
        }
        if (facilityName) {
          breadcrumbs[facilityName] = `/clinic/${facilitySlug}`;
        } else {
          null;
        }
      } else {
        breadcrumbs[facilityTypes.HOSPITAL] =
          countryName === "India"
            ? "/hospitals"
            : `/hospitals/${toLower(countryName)}`;
        if (cityName) {
          breadcrumbs[cityName] = `/hospitals/${citySlug}`;
        } else {
          null;
        }
        if (facilityName) {
          breadcrumbs[facilityName] = `/hospital/${facilitySlug}`;
        } else {
          null;
        }
      }
      return breadcrumbs;
    } catch (error) {
      throw error;
    }
  }

  /**
   * ---------------------
   *      Listing
   * ---------------------
   */

  async listing(
    customPage: Page,
    xPublicUrl: string,
    { pageType, category, city_state_country, area },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      if (area && city_state_country !== area?.city_id) {
        throw new NotFound("Area doesn't belong to city!");
      }
      const facilities: any = await this.facilityRepo.listing(
        customPage,
        {
          category,
          pageType,
          city_state_country,
          area,
        },
        pageOptionsDto
      );
      let result: any = [];
      let ratingsTotal: number = 0;
      let ratingsCount: number = 0;
      if (facilities.data.length > 0) {
        result = await Promise.all(
          facilities.data.map(async (facility) => {
            const rating = await this.facilityRepo.getFacilityRatings(
              facility?.id
            );

            if (rating?.average_rating) {
              ratingsTotal += rating?.average_rating * rating?.rating_count;
              ratingsCount += rating?.rating_count;
            }
            return {
              type: facility?.type,
              name: facility?.name,
              established_in: facility?.established_in,
              website: facility?.website,
              beds: facility?.beds,
              ambulance: facility?.ambulance,
              slug: facility?.slug,
              calling_number: facility?.phone || null,
              emergency_number: facility?.emergency_number,
              address_line: facility?.address_line,
              additional_address_line: facility?.additional_address_line,
              landmark: facility?.landmark,
              full_address_line: this.getFullAddressLine(
                facility?.address_line,
                facility?.additional_address_line,
                facility?.landmark
              ),
              text_info: facility?.page_meta?.text_info || null,
              url:
                facility?.type && facility?.slug && facility?.status_id == 1
                  ? `/${lowerCase(facility?.type)}/${facility?.slug}`
                  : null,
              doctors_count: facility?.doctors_count,
              logo: facility?.media
                ? {
                    url: getImageUrl(
                      facility?.media,
                      "facility_profile_desktop"
                    ),
                    alt_text: `${facility?.name}'s logo`,
                  }
                : {
                    url: null,
                    alt_text: `${facility?.name}'s logo`,
                  },
              map_link:
                facility?.latitude && facility?.longitude
                  ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility?.latitude},${facility?.longitude}`
                  : null,
              // open_status: this.getOpenStatus(facility?.meta_data),
              "24x7": facility?.meta_data?.["24x7"] || false,
              // TODO (function logic half done)
              open_hours: {},
              city: {
                name: facility?.city_name,
              },
              area: {
                name: facility?.area?.name,
                nearby_localities: facility?.area?.meta_data?.nearby_localities,
              },
              country: {
                name: facility?.country_name,
              },
              amenities: await this.getFacilityAmenity(facility?.id),
              ratings: rating,
            };
          })
        );
      }

      const relatedCostPages: {
        label: string;
        links: LooseObject;
      } = await this.relatedCostPages(
        category,
        city_state_country,
        pageType,
        area
      );

      const CityStateCountrySlug: Slug = await this.getSlugOfLocationType(
        pageType,
        city_state_country,
        area
      );

      const breadcrumbs: LooseObject = this.getBreadcrumbsOfListing(
        pageType,
        category,
        CityStateCountrySlug
      );

      const faqs: {
        label: string;
        data: LooseObject[];
      } = await this.getFaq(pageType, category);

      const leadFormSource: {
        source: string;
        service: string | null;
        specialization: string | null;
      } = await this.leadFormSource(pageType, category, CityStateCountrySlug);

      const leadTemplates = await this.leadTemplatesofListing(customPage);

      const bottomContent = {
        content: customPage?.meta_data?.bottom_content || null,
        button_text: customPage?.meta_data?.bottom_content_button_text || null,
      };

      const topContent = {
        content: customPage?.meta_data?.top_content || null,
        button_text: customPage?.meta_data?.top_content_button_text || null,
      };

      const pageHeading = this.pageHeading(
        customPage,
        category,
        CityStateCountrySlug,
        pageType
      );
      const description = this.description(
        customPage,
        category,
        CityStateCountrySlug,
        facilities
      );
      const Title = this.title(
        customPage,
        category,
        CityStateCountrySlug,
        pageType,
        facilities
      );
      const contentSection = this.contentSection(pageType);
      const customLinks = this.getCustomLinks(customPage);
      const relevantLinks = await this.getRelevantLinks(
        category,
        pageType,
        CityStateCountrySlug
      );
      const relatedQuestion = await this.relatedQuestions(category);

      return {
        facilities: result,
        ratings: {
          average_rating: Math.round(100 * (ratingsTotal / ratingsCount)) / 100,
          rating_count: ratingsCount,
        },
        listing_type: pageType,
        meta: facilities.meta,
        breadcrumbs,
        faqs,
        lead_form_source: leadFormSource,
        bottom_content: bottomContent,
        top_content: topContent,
        page_heading: pageHeading,
        description,
        title: Title,
        content_sections: contentSection,
        custom_links: customLinks,
        lead_templates: leadTemplates,
        state_and_city_links: await this.getStateCityLinks(
          pageType,
          category,
          city_state_country
        ),
        location_based_links: await this.getLocationBasedLinks(
          city_state_country,
          pageType,
          category
        ),
        other_category_based_links:
          await this.internalLinking.getCategoryBasedLinks(
            city_state_country || COUNTRY_ID.INDIA,
            pageType,
            category
          ),
        child_category_based_links:
          await this.internalLinking.getChildCategoryLinks(
            city_state_country || COUNTRY_ID.INDIA,
            pageType,
            category
          ),
        specialization_based_links:
          await this.internalLinking.getSpecializationLinksByLocation(
            city_state_country || COUNTRY_ID.INDIA,
            pageType
          ),
        relevant_links: relevantLinks,
        related_questions: relatedQuestion,
        related_cost_pages: relatedCostPages,
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        robots: this.robots(customPage, pageOptionsDto, facilities),
      };
    } catch (error) {
      throw error;
    }
  }

  async getFacilityAmenity(facilityId: number) {
    try {
      let amenities: {
        category: string;
        service: string;
      }[] = await this.facilityRepo.getFacilityAmenity(facilityId);

      const result = _.mapValues(
        _.groupBy(amenities, "category"),
        (amenitiesArr) => {
          let arr = _.uniqBy(
            amenitiesArr,
            function (obj: { category: string; service: string }) {
              return obj.service;
            }
          );
          return arr.map((amenity) => amenity?.service);
        }
      );
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getStateCityLinks(
    pageType: string,
    category: {
      id: number;
      name: string;
      slug: string;
    },
    city_state_country: number
  ) {
    try {
      let key: string = "";
      if (category?.id) {
        key = `${REDIS_KEYS.STATE_CITY_LINKS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.CATEGORY_NAME}#${category?.name}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}`;
      } else {
        key = `${REDIS_KEYS.STATE_CITY_LINKS}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${city_state_country}`;
      }
      const cacheResults = await redisClient.get(key);
      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.getStateCityLinks.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.getStateCityLinks.name);
        const result = {
          label: "Filter by geography",
          links: {},
        };
        if (category?.id) {
          let serviceIds: number[];
          let specializationIds: number[];
          let facilityType: string = facilityTypes.HOSPITAL;
          const listingType: string = pageType;

          serviceIds = await this.categoryRepo.getCategoryServiceIds(
            category?.id
          );
          specializationIds =
            await this.categoryRepo.getCategorySpecializationIds(category?.id);

          if (
            [
              FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            let states: {
              name: string;
              slug: string;
            }[] = [];

            result.label = "Hospitals by State";

            if (
              [
                FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf(),
                FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              facilityType = facilityTypes.CLINIC;
            }

            if (serviceIds.length > 0) {
              const serStates = await getQueryManager()
                .createQueryBuilder(State, "state")
                .select(["state.name AS name", "slug.slug AS slug"])
                .innerJoin(City, "city", "city.state_id = state.id")
                .innerJoin(Facility, "facility", "facility.city_id = city.id")
                .innerJoin(
                  ServiceProvider,
                  "serProvider",
                  "serProvider.service_providers_id = facility.id AND serProvider.service_providers_type = 'Facility' AND serProvider.service_id IN (:...serviceIds)",
                  { serviceIds }
                )
                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = state.id AND slug.sluggable_type = 'State'"
                )
                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .getRawMany();
              states = [...states, ...serStates];
            } else if (specializationIds.length > 0) {
              const specStates = await getQueryManager()
                .createQueryBuilder(State, "state")
                .select(["state.name AS name", "slug.slug AS slug"])
                .innerJoin(City, "city", "city.state_id = state.id")
                .innerJoin(Facility, "facility", "facility.city_id = city.id")

                .innerJoin(
                  SpecializationOwner,
                  "specOwner",
                  "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility' AND specOwner.specialization_id IN (:...specializationIds)",
                  { specializationIds }
                )
                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = state.id AND slug.sluggable_type = 'State'"
                )
                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .getRawMany();
              states = [...states, ...specStates];
            } else {
              const allStates = await getQueryManager()
                .createQueryBuilder(State, "state")
                .select(["state.name AS name", "slug.slug AS slug"])
                .innerJoin(City, "city", "city.state_id = state.id")
                .innerJoin(Facility, "facility", "facility.city_id = city.id")

                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = state.id AND slug.sluggable_type = 'State'"
                )
                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .andWhere("state.country_id = 101")
                .getRawMany();
              states = [...states, ...allStates];
            }
            states.forEach((state) => {
              if (facilityType === facilityTypes.HOSPITAL) {
                result.links[state.name] = category?.slug
                  ? `/${facilityType.toLowerCase()}s/${category.slug}/${
                      state.slug
                    }`
                  : `/${facilityType.toLowerCase()}s/${state.slug}`;
              }
              if (facilityType === facilityTypes.CLINIC) {
                result.links[state.name] = category?.slug
                  ? `/${facilityType.toLowerCase()}s/${category.slug}/${
                      state.slug
                    }`
                  : `/${facilityType.toLowerCase()}s/${state.slug}`;
              }
            });
          }
          if (
            listingType ===
              FACILITYLISTINGTYPE.HOSPITAL_STATE_LISTING.valueOf() ||
            listingType === FACILITYLISTINGTYPE.CLINIC_STATE_LISTING.valueOf()
          ) {
            result.label = "Hospital by cities";

            const cities = await getQueryManager()
              .createQueryBuilder(City, "city")
              .select(["city.name AS name", "slug.slug AS slug"])
              .innerJoin(Facility, "facility", "facility.city_id = city.id")
              .leftJoin(
                Slug,
                "slug",
                "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
              )
              .where("facility.type = :facilityType", { facilityType })
              .andWhere("facility.status_id = 1")
              .andWhere("facility.country_id = 101")
              .andWhere("city.state_id = :stateId", {
                stateId: city_state_country,
              })
              .getRawMany();
            cities.forEach((city) => {
              if (facilityType === facilityTypes.HOSPITAL) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  city.slug
                }`;
              }
              if (facilityType === facilityTypes.CLINIC) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  city.slug
                }`;
              }
            });
          }

          if (
            listingType ===
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf() ||
            listingType ===
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf()
          ) {
            let cities: {
              name: string;
              slug: string;
            }[] = [];

            result.label = `${category?.name} Hospitals by cities`;

            if (
              listingType ===
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf()
            )
              facilityType = facilityTypes.CLINIC;
            if (serviceIds.length > 0) {
              const cities1 = await getQueryManager()
                .createQueryBuilder(City, "city")
                .select(["city.name AS name", "slug.slug AS slug"])
                .innerJoin(Facility, "facility", "facility.city_id = city.id")
                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
                )
                .innerJoin(
                  ServiceProvider,
                  "serProvider",
                  "serProvider.service_providers_id = facility.id AND serProvider.service_providers_type = 'Facility' AND serProvider.service_id IN (:...serviceIds)",
                  { serviceIds }
                )

                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .andWhere("city.state_id = :stateId", {
                  stateId: city_state_country,
                })

                .limit(100)
                .getRawMany();
              cities = [...cities, ...cities1];
            }
            if (specializationIds.length > 0) {
              const cities2 = await getQueryManager()
                .createQueryBuilder(City, "city")
                .select(["city.name AS name", "slug.slug AS slug"])
                .innerJoin(Facility, "facility", "facility.city_id = city.id")
                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
                )

                .innerJoin(
                  SpecializationOwner,
                  "specOwner",
                  "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility' AND specOwner.specialization_id IN (:...specializationIds)",
                  { specializationIds }
                )
                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .andWhere("city.state_id = :stateId", {
                  stateId: city_state_country,
                })

                .limit(100)
                .getRawMany();
              cities = [...cities, ...cities2];
            }

            cities.forEach((city) => {
              if (facilityType === facilityTypes.HOSPITAL) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  category?.slug
                }/${city.slug}`;
              }
              if (facilityType === facilityTypes.CLINIC) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  category?.slug
                }/${city.slug}`;
              }
            });
          }
          if (
            listingType ===
              FACILITYLISTINGTYPE.HOSPITAL_CITY_LISTING.valueOf() ||
            listingType === FACILITYLISTINGTYPE.CLINIC_CITY_LISTING.valueOf()
          ) {
            result.label = "Hospitals by cities";

            const stateId = await getQueryManager()
              .createQueryBuilder(City, "city")
              .select(["city.state_id AS state_id"])
              .where("city.id = :cityId", { cityId: city_state_country })
              .getRawOne();

            const cities = await getQueryManager()
              .createQueryBuilder(City, "city")
              .select(["city.name AS name", "slug.slug AS slug"])
              .innerJoin(Facility, "facility", "facility.city_id = city.id")
              .leftJoin(
                Slug,
                "slug",
                "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
              )
              .where("facility.type = :facilityType", { facilityType })
              .andWhere("facility.status_id = 1")
              .andWhere("facility.country_id = 101")
              .andWhere("city.state_id = :stateId", {
                stateId: stateId?.state_id,
              })

              .getRawMany();
            cities.forEach((city) => {
              if (facilityType === facilityTypes.HOSPITAL) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  city.slug
                }`;
              }
              if (facilityType === facilityTypes.CLINIC) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  city.slug
                }`;
              }
            });
          }

          if (
            listingType ===
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf() ||
            listingType ===
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf()
          ) {
            let cities: {
              name: string;
              slug: string;
            }[] = [];

            result.label = `${category?.name} Hospitals by cities`;
            const stateId = await getQueryManager()
              .createQueryBuilder(City, "city")
              .select(["city.state_id AS state_id"])
              .where("city.id = :cityId", { cityId: city_state_country })
              .getRawOne();

            if (
              listingType ===
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf()
            )
              facilityType = facilityTypes.CLINIC;
            if (serviceIds.length > 0) {
              const cities1 = await getQueryManager()
                .createQueryBuilder(City, "city")
                .select(["city.name AS name", "slug.slug AS slug"])
                .innerJoin(Facility, "facility", "facility.city_id = city.id")
                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
                )
                .innerJoin(
                  ServiceProvider,
                  "serProvider",
                  "serProvider.service_providers_id = facility.id AND serProvider.service_providers_type = 'Facility' AND serProvider.service_id IN (:...serviceIds)",
                  { serviceIds }
                )

                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .andWhere("city.state_id = :stateId", {
                  stateId: stateId?.state_id,
                })

                .limit(100)
                .getRawMany();
              cities = [...cities, ...cities1];
            }
            if (specializationIds.length > 0) {
              const cities2 = await getQueryManager()
                .createQueryBuilder(City, "city")
                .select(["city.name AS name", "slug.slug AS slug"])
                .innerJoin(Facility, "facility", "facility.city_id = city.id")
                .leftJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
                )

                .innerJoin(
                  SpecializationOwner,
                  "specOwner",
                  "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility' AND specOwner.specialization_id IN (:...specializationIds)",
                  { specializationIds }
                )
                .where("facility.type = :facilityType", { facilityType })
                .andWhere("facility.status_id = 1")
                .andWhere("facility.country_id = 101")
                .andWhere("city.state_id = :stateId", {
                  stateId: stateId?.state_id,
                })

                .limit(100)
                .getRawMany();
              cities = [...cities, ...cities2];
            }

            cities.forEach((city) => {
              if (facilityType === facilityTypes.HOSPITAL) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  category?.slug
                }/${city.slug}`;
              }
              if (facilityType === facilityTypes.CLINIC) {
                result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                  category?.slug
                }/${city.slug}`;
              }

              cities.forEach((city) => {
                if (facilityType === facilityTypes.HOSPITAL) {
                  result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                    category?.slug
                  }/${city.slug}`;
                }
                if (facilityType === facilityTypes.CLINIC) {
                  result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                    category?.slug
                  }/${city.slug}`;
                }
              });
            });
          }
        }
        await redisClient.set(key, JSON.stringify(result), {
          EX: EXPIRY.FOURTEEN_DAYS,
        });
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  getCustomLinks(customPage: Page) {
    try {
      const arr = {
        label: customPage?.meta_data?.side_links?.label || "Relevant",
        links: {},
      };

      if (customPage?.meta_data?.side_links) {
        Object.keys(customPage.meta_data.side_links.links).forEach((obj) => {
          arr.links[customPage.meta_data.side_links.links[obj]] = obj;
        });
      }
      return arr;
    } catch (error) {
      throw error;
    }
  }

  robots(
    customPage: Page,
    pageOptionsDto: PageOptionsDto,
    facilities: { data: string | any[] }
  ) {
    try {
      if (process.env.NODE_ENV !== "production") {
        return "nofollow, noindex";
      }
      if (customPage?.meta_data?.robots) {
        return customPage.meta_data.robots;
      }

      if (facilities?.data?.length < 4 && pageOptionsDto.page === 1) {
        return "nofollow, noindex";
      }
      return "follow, index";
    } catch (error) {
      throw error;
    }
  }

  contentSection(_pageType: string) {
    return {
      heading: null,
      sections: [],
    };
  }

  async relatedCostPages(
    category: { id: number; name: string },
    cityStateCountry: number,
    pageType: string,
    area: {
      id: number;
    }
  ) {
    try {
      let key: string = "";
      if (category?.id) {
        key = `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${cityStateCountry}`;
      } else {
        key = `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.AREA_ID}#${area?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${cityStateCountry}`;
      }
      const cacheResults = await redisClient.get(key);
      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.relatedCostPages.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.relatedCostPages.name);
        let costPage: any;

        const cityStateCountryIdOrName: number = cityStateCountry
          ? cityStateCountry
          : COUNTRY_ID.INDIA;
        let cityStateCountryName = await this.getSlugOfLocationType(
          pageType,
          cityStateCountryIdOrName,
          area
        );
        const capitalizedName = _.capitalize(cityStateCountryName?.slug);
        const result = {
          label: `Cost of Treatment in ${capitalizedName}`,
          links: [],
        };
        if (category) {
          if (_.toLower(pageType).indexOf(_.toLower(ENTITY.COUNTRY)) > -1) {
            costPage = await getQueryManager()
              .createQueryBuilder(Cost, "cost")
              .select("cost_page_id", "avg")
              .where("cost.costable_id = :id", {
                id: category?.id,
              })
              .andWhere('costable_type="Service"')
              .andWhere('location_type="Country"')
              .andWhere("location_id=:locid", {
                locid: cityStateCountryIdOrName,
              })
              .getRawMany();
          } else {
            costPage = await getQueryManager()
              .createQueryBuilder(Cost, "cost")
              .select("cost_page_id", "avg")
              .where("cost.costable_id = :id", { id: category.id })
              .andWhere('costable_type = "Service"')
              .andWhere('location_type = "City"')
              .andWhere("location_id = :locid", {
                locid: cityStateCountryIdOrName,
              })
              .getRawMany();
          }
          let page;
          if (costPage) {
            page = getQueryManager()
              .createQueryBuilder(Page, "page")
              .where("page.id=:id", { id: costPage.cost_page_id });
            result.links[`${category.name} - ${costPage.avg}`] = page.url;
          }
        }
        await redisClient.set(key, JSON.stringify(result), {
          EX: EXPIRY.FOURTEEN_DAYS,
        });
        return result;
      }
      return { label: "Cost of Treatment", links: [] };
    } catch (error: any) {
      throw error;
    }
  }

  async relatedQuestions(categoryObj: {
    id: number;
    name: string;
    slug: string;
  }) {
    try {
      let result = {
        label: `Questions & Answers ${
          categoryObj ? 'on "' + categoryObj?.name + '"' : ""
        }`,
        questions_count: 0,
        hub_page_link: `/questions/${categoryObj?.slug || ""}`,
        hub_page_links: {},
        questions: [],
      };
      let questions = await this.facilityRepo.relatedQuestions(categoryObj);
      if (questions) {
        const length = questions.length;
        questions = questions.slice(0, 5);

        const questionsArray: any = [];
        questions.forEach((question) => {
          questionsArray.push({
            body: question.body,
            answers_count: question.answers_count,
            slug: question.slug,
            meta_text:
              question?.patient_age && question.patient_gender
                ? `${question?.patient_gender} | ${question?.patient_age}`
                : null,
            updated_at: this.getLastEditAttribute(
              new Date(question.updated_at)
            ),
            top_answer: {
              body: question.answer_body,
              author: {
                author_type: question.answer_author_type,
                full_name: `${question?.title_name} ${question?.first_name} ${question?.last_name}`,
                display_picture: question?.media_name
                  ? {
                      url: getImageUrl(question?.media_name, "display_picture"),
                      alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: "Doctor's profile picture",
                    },
                slug: question.docSlug,
                url: `/doctor/${question.docSlug}`,
              },
            },
          });
        });

        const childCategories = await this.categoryRepo.getChildCategories(
          categoryObj?.id
        );

        const parentCategory = await this.categoryRepo.getParentCategoryId(
          categoryObj
        );

        const hub_page_links: {
          [key: string]: string;
        } = {};

        if (childCategories) {
          childCategories.forEach((child) => {
            hub_page_links[child.name] = `/questions/${child.slug}`;
          });
        }

        if (parentCategory) {
          hub_page_links[
            parentCategory.name
          ] = `/questions/${parentCategory.slug}`;
        }
        hub_page_links[categoryObj?.name] = `/questions/${categoryObj?.slug}`;
        result = {
          label: `Questions & Answers ${
            categoryObj ? 'on "' + categoryObj?.name + '"' : ""
          } (${length})`,
          questions_count: length,
          hub_page_link: `/questions/${categoryObj?.slug || ""}`,
          hub_page_links: hub_page_links,
          questions: questionsArray,
        };
      }
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  getLastEditAttribute(updated_at: Date) {
    try {
      const monthNames = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "June",
        "July",
        "Aug",
        "Sept",
        "Oct",
        "Nov",
        "Dec",
      ];

      if (updated_at.getDate() === 1)
        return `${updated_at.getDate()}st ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else if (updated_at.getDate() === 2)
        return `${updated_at.getDate()}nd ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else if (updated_at.getDate() === 3)
        return `${updated_at.getDate()}rd ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else
        return `${updated_at.getDate()}th ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
    } catch (error) {
      throw error;
    }
  }

  title(
    customPage: Page,
    categoryObj: { name: string | undefined },
    cityStateCountrySlug: Slug | null | undefined,
    pageType: string,
    facilities: { data: { type: string | undefined }[] }
  ) {
    try {
      if (customPage?.title) {
        return customPage?.title;
      }

      let title = "";
      const category1 = _.capitalize(categoryObj?.name);
      let type = _.capitalize(facilities?.data[0]?.type);
      const location = _.capitalize(cityStateCountrySlug?.slug);

      if (
        customPage?.meta_data?.top_content &&
        [
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        type = "Clinic";
        title = `How much does ${category1} cost in ${location}?`;
      } else {
        type = "Hospital";
        title = "10 Best ";
        title += category1 ? `${category1} ` : "";
        title += type === "Both " ? "Hospitals " : `${type}s `;
        title += location ? `in ${location} ` : "";
      }
      title += `- Updated ${new Date().getFullYear()} | ClinicSpots`;

      return title;
    } catch (error: any) {
      Logger.log(error);
    }
  }

  async getRelevantLinks(
    categoryObj: {
      id: number;
      name: string;
      slug: string;
    },
    pageType: string,
    slugs: Slug | null | undefined
  ) {
    try {
      const arr: {
        label: string;
        links: {
          [key: string]: string | undefined;
        };
      } = {
        label: "Filter by Treatments & Procedures",
        links: {},
      };

      if (
        pageType ==
        FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf()
      ) {
        const childCategories: { name: string; slug: number }[] =
          await this.categoryRepo.getChildCategories(categoryObj?.id);

        if (childCategories) {
          childCategories.forEach((child) => {
            arr.links[child.name] = `/hospitals/${child.slug}`;
          });
        }
      } else if (
        pageType ===
        FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf()
      ) {
        const childCategories: { name: string; slug: number }[] =
          await this.categoryRepo.getChildCategories(categoryObj?.id);

        const parentCategory: { name: string; slug: number } =
          await this.categoryRepo.getParentCategoryId(categoryObj);
        if (childCategories) {
          childCategories.forEach((child) => {
            arr.links[child.name] = slugs?.slug
              ? `/hospitals/${child.slug}/${slugs.slug}`
              : `/hospitals/${child.slug}`;
          });
        } else {
          if (parentCategory) {
            arr.links[parentCategory.name] = slugs?.slug
              ? `/hospitals/${parentCategory.slug}/${slugs.slug}`
              : slugs?.slug;
          }
        }
      } else if (
        pageType ===
        FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf()
      ) {
        const childCategories: {
          name: string;
          slug: number;
          facility_listing_type: string;
        }[] = await this.categoryRepo.getChildCategories(categoryObj?.id);

        const parentCategory: {
          name: string;
          slug: number;
          facility_listing_type: string;
        } = await this.categoryRepo.getParentCategoryId(categoryObj);
        if (childCategories) {
          childCategories.forEach((child) => {
            if (
              child.facility_listing_type === "Both" ||
              child.facility_listing_type === facilityTypes.HOSPITAL
            )
              arr.links[child.name] = slugs?.slug
                ? `/hospitals/${child.slug}/${slugs.slug}`
                : `/hospitals/${child.slug}`;
            else
              arr.links[child.name] = slugs?.slug
                ? `/clinics/${child.slug}/${slugs.slug}`
                : `/clinics/${child.slug}`;
          });
        } else {
          if (parentCategory) {
            if (
              parentCategory.facility_listing_type === "Both" ||
              parentCategory.facility_listing_type === facilityTypes.HOSPITAL
            )
              arr.links[parentCategory.name] = slugs?.slug
                ? `/hospitals/${parentCategory.slug}/${slugs?.slug}`
                : `/hospitals/${parentCategory.slug}`;
            else
              arr.links[parentCategory.name] = slugs?.slug
                ? `/clinics/${parentCategory.slug}/${slugs.slug}`
                : `/clinics/${parentCategory.slug}`;
          }
        }
      } else if (pageType === FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf()) {
        const hubCategories: {
          name: string;
          slug: number;
          facility_listing_type: string;
        }[] = await this.categoryRepo.getHubCategories();

        if (hubCategories) {
          hubCategories.forEach((child) => {
            if (
              child.facility_listing_type === "Both" ||
              child.facility_listing_type === facilityTypes.HOSPITAL
            )
              arr.links[child.name] = slugs?.slug
                ? `/hospitals/${child.slug}/${slugs?.slug}`
                : `/hospitals/${child.slug}`;
            else
              arr.links[child.name] = slugs?.slug
                ? `/clinics/${child.slug}/${slugs?.slug}`
                : `/clinics/${child.slug}`;
          });
        }
      } else if (pageType === FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf()) {
        const hubCategories: {
          name: string;
          slug: number;
          facility_listing_type: string;
        }[] = await this.categoryRepo.getHubCategories();

        if (hubCategories) {
          hubCategories.forEach((child) => {
            if (
              child.facility_listing_type === "Both" ||
              child.facility_listing_type === facilityTypes.CLINIC
            )
              arr.links[child.name] = slugs?.slug
                ? `/clinics/${child.slug}/${slugs?.slug}`
                : `/clinics/${child.slug}`;
            else
              arr.links[child.name] = slugs?.slug
                ? `/hospitals/${child.slug}/${slugs?.slug}`
                : `/hospitals/${child.slug}`;
          });
        }
      } else if (
        pageType === FACILITYLISTINGTYPE.HOSPITAL_STATE_LISTING.valueOf() ||
        pageType === FACILITYLISTINGTYPE.HOSPITAL_CITY_LISTING.valueOf()
      ) {
        {
          const hubCategories: {
            name: string;
            slug: number;
            facility_listing_type: string;
          }[] = await this.categoryRepo.getHubCategories();

          if (hubCategories) {
            hubCategories.forEach((child) => {
              if (
                child.facility_listing_type === "Both" ||
                child.facility_listing_type === facilityTypes.HOSPITAL
              )
                arr.links[child.name] = slugs?.slug
                  ? `/hospitals/${child.slug}/${slugs?.slug}`
                  : `/hospitals/${child.slug}`;
              else
                arr.links[child.name] = slugs?.slug
                  ? `/clinics/${child.slug}/${slugs?.slug}`
                  : `/clinics/${child.slug}`;
            });
          }
        }
      } else if (
        pageType === FACILITYLISTINGTYPE.HOSPITAL_AREA_LISTING.valueOf()
      ) {
        {
          const cityObj: {
            name: string;
          } = await this.cityRepo.getCityByAreaId(slugs?.sluggable_id);
          const hubCategories: {
            name: string;
            slug: number;
            facility_listing_type: string;
          }[] = await this.categoryRepo.getHubCategories();

          if (hubCategories) {
            hubCategories.forEach((child) => {
              if (
                child.facility_listing_type === "Both" ||
                child.facility_listing_type === facilityTypes.HOSPITAL
              )
                arr.links[
                  child.name
                ] = `/hospitals/${child.slug}/${cityObj?.name}`;
              else arr.links[child.name] = `/clinics/${child.slug}`;
            });
          }
        }
      } else if (
        pageType ===
        FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf()
      ) {
        const childCategories: {
          name: string;
          slug: number;
          facility_listing_type: string;
        }[] = await this.categoryRepo.getChildCategories(categoryObj?.id);

        const parentCategory: {
          name: string;
          slug: number;
          facility_listing_type: string;
        } = await this.categoryRepo.getParentCategoryId(categoryObj);
        if (childCategories) {
          childCategories.forEach((child) => {
            if (
              child.facility_listing_type === "Both" ||
              child.facility_listing_type === facilityTypes.HOSPITAL
            )
              arr.links[child.name] = slugs?.slug
                ? `/hospitals/${child.slug}/${slugs?.slug}`
                : `/hospitals/${child.slug}`;
            else
              arr.links[child.name] = slugs?.slug
                ? `/clinics/${child.slug}/${slugs?.slug}`
                : `/clinics/${child.slug}`;
          });
        } else {
          if (parentCategory) {
            if (
              parentCategory.facility_listing_type === "Both" ||
              parentCategory.facility_listing_type === facilityTypes.HOSPITAL
            )
              arr.links[parentCategory.name] = slugs?.slug
                ? `/hospitals/${parentCategory.slug}/${slugs?.slug}`
                : `/hospitals/${parentCategory.slug}`;
            else
              arr.links[parentCategory.name] = slugs?.slug
                ? `/clinics/${parentCategory.slug}`
                : `/clinics/${parentCategory.slug}`;
          }
        }
      } else if (
        pageType === FACILITYLISTINGTYPE.HOSPITAL_COUNTRY_LISTING.valueOf()
      ) {
        const hubCategories: {
          name: string;
          slug: number;
          facility_listing_type: string;
        }[] = await this.categoryRepo.getHubCategories();

        if (hubCategories) {
          hubCategories.forEach((child) => {
            if (
              child.facility_listing_type === "Both" ||
              child.facility_listing_type === facilityTypes.HOSPITAL
            )
              arr.links[child.name] = `/hospitals/${child.slug}`;
            else arr.links[child.name] = `/clinics/${child.slug}`;
          });
        }
      }
      arr.links = Object.fromEntries(Object.entries(arr.links).slice(0, 8));
      return arr;
    } catch (error) {
      throw error;
    }
  }

  description(
    customPage: Page,
    categoryObj: { name: string | undefined },
    cityStateCountrySlug: Slug | null | undefined,
    facilities: { data: { type: string | undefined }[] }
  ) {
    try {
      if (customPage?.description) {
        return customPage.description;
      }
      const category = _.capitalize(categoryObj?.name);
      const type = _.capitalize(facilities?.data[0]?.type);
      const location = _.capitalize(cityStateCountrySlug?.slug);
      let description = "Well researched list of best ";
      description += category ? `${category} ` : "";
      description += type ? `${type} ` : "hospitals ";
      description +=
        (location ? `in ${location}` : "") +
        ", updated in " +
        new Date().getFullYear() +
        ". Get detailed information about each ";
      description +=
        (type ? type.toLowerCase() : facilityTypes.HOSPITAL) +
        " & the visiting doctors, book appointments, contact ";
      description +=
        (type ? type.toLowerCase() : facilityTypes.HOSPITAL) +
        " & plan your visit.";

      return description;
    } catch (error) {
      throw error;
    }
  }

  pageHeading(
    customPage: Page,
    category: { name: string },
    cityStateCountrySlug: Slug | null | undefined,
    pageType: string
  ) {
    try {
      if (customPage?.meta_data["page_heading"]) {
        return customPage.meta_data["page_heading"];
      }
      let type: string = "";
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        type = "Clinic";
      } else {
        type = "Hospital";
      }

      const Category = _.capitalize(category?.name);
      const location = _.capitalize(cityStateCountrySlug?.slug);
      let heading = "Best ";
      heading += Category ? `${Category} ` : "";
      heading += `${type}s `;
      heading += location ? `in ${location}` : "";

      return heading;
    } catch (error) {
      throw error;
    }
  }

  async getLocationBasedLinks(
    city_state_country: number,
    pageType: string,
    categoryObj: { name: string; slug: string }
  ) {
    try {
      const result = {
        label: "Other Searched Cities",
        links: {},
      };

      if (
        _.toLower(pageType).indexOf(_.toLower(ENTITY.COUNTRY)) > -1 ||
        _.toLower(pageType).indexOf(_.toLower(COUNTRY_NAME.INDIA)) > -1
      ) {
        if (_.toLower(pageType).indexOf(_.toLower(facilityTypes.CLINIC)) >= 0) {
          if (
            [
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            if (
              !city_state_country ||
              city_state_country === COUNTRY_ID.INDIA
            ) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Mumbai`
              ] = `/clinics/${categorySlugString}/mumbai`;
              result.links[
                `${categoryObj.name} clinics in Delhi`
              ] = `/clinics/${categorySlugString}/delhi`;
              result.links[
                `${categoryObj.name} clinics in Bangalore`
              ] = `/clinics/${categorySlugString}/bangalore`;
              result.links[
                `${categoryObj.name} clinics in Chennai`
              ] = `/clinics/${categorySlugString}/chennai`;
              result.links[
                `${categoryObj.name} clinics in Hyderabad`
              ] = `/clinics/${categorySlugString}/hyderabad`;
              result.links[
                `${categoryObj.name} clinics in Pune`
              ] = `/clinics/${categorySlugString}/pune`;
              result.links[
                `${categoryObj.name} clinics in Ahmedabad`
              ] = `/clinics/${categorySlugString}/ahmedabad`;
              result.links[
                `${categoryObj.name} clinics in Kolkata`
              ] = `/clinics/${categorySlugString}/kolkata`;
              result.links[
                `${categoryObj.name} clinics in Noida`
              ] = `/clinics/${categorySlugString}/noida`;
              result.links[
                `${categoryObj.name} clinics in Gurgaon`
              ] = `/clinics/${categorySlugString}/gurgaon`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.TURKEY
            ) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Istanbul`
              ] = `/clinics/${categorySlugString}/istanbul`;
              result.links[
                `${categoryObj.name} clinics in Ankara`
              ] = `/clinics/${categorySlugString}/ankara`;
              result.links[
                `${categoryObj.name} clinics in Antalya`
              ] = `/clinics/${categorySlugString}/antalya`;
              result.links[
                `${categoryObj.name} clinics in Bursa`
              ] = `/clinics/${categorySlugString}/bursa`;
              result.links[
                `${categoryObj.name} clinics in Izmir`
              ] = `/clinics/${categorySlugString}/izmir`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.THAILAND
            ) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Bangkok`
              ] = `/clinics/${categorySlugString}/bangkok`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.UNITED_ARAB_EMIRATES
            ) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Dubai`
              ] = `/clinics/${categorySlugString}/dubai`;
              result.links[
                `${categoryObj.name} clinics in Abu Dhabi`
              ] = `/clinics/${categorySlugString}/abu-dhabi`;
            }
          } else {
            if (
              !city_state_country ||
              city_state_country === COUNTRY_ID.INDIA
            ) {
              result.links[`Clinics in Mumbai`] = `/clinics/mumbai`;
              result.links[`Clinics in Delhi`] = `/clinics/delhi`;
              result.links[`Clinics in Bangalore`] = `/clinics/bangalore`;
              result.links[`Clinics in Chennai`] = `/clinics/chennai`;
              result.links[`Clinics in Hyderabad`] = `/clinics/hyderabad`;
              result.links[`Clinics in Pune`] = `/clinics/pune`;
              result.links[`Clinics in Ahmedabad`] = `/clinics/ahmedabad`;
              result.links[`Clinics in Kolkata`] = `/clinics/kolkata`;
              result.links[`Clinics in Noida`] = `/clinics/noida`;
              result.links[`Clinics in Gurgaon`] = `/clinics/gurgaon`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.TURKEY
            ) {
              result.links[`Clinics in Istanbul`] = `/clinics/istanbul`;
              result.links[`Clinics in Ankara`] = `/clinics/ankara`;
              result.links[`Clinics in Antalya`] = `/clinics/antalya`;
              result.links[`Clinics in Bursa`] = `/clinics/bursa`;
              result.links[`Clinics in Izmir`] = `/clinics/izmir`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.THAILAND
            ) {
              result.links[`Clinics in Bangkok`] = `/clinics/bangkok`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.UNITED_ARAB_EMIRATES
            ) {
              result.links[`Clinics in Dubai`] = `/clinics/dubai`;
              result.links[`Clinics in Abu Dhabi`] = `/clinics/abu-dhabi`;
            }
          }
        }

        if (
          _.toLower(pageType).indexOf(_.toLower(facilityTypes.HOSPITAL)) >= 0
        ) {
          if (
            [
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            if (
              !city_state_country ||
              city_state_country === COUNTRY_ID.INDIA
            ) {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Mumbai`
              ] = `/hospitals/${categorySlugString}/mumbai`;
              result.links[
                `${categoryObj.name} Hospitals in Delhi`
              ] = `/hospitals/${categorySlugString}/delhi`;
              result.links[
                `${categoryObj.name} Hospitals in Bangalore`
              ] = `/hospitals/${categorySlugString}/bangalore`;
              result.links[
                `${categoryObj.name} Hospitals in Chennai`
              ] = `/hospitals/${categorySlugString}/chennai`;
              result.links[
                `${categoryObj.name} Hospitals in Hyderabad`
              ] = `/hospitals/${categorySlugString}/hyderabad`;
              result.links[
                `${categoryObj.name} Hospitals in Pune`
              ] = `/hospitals/${categorySlugString}/pune`;
              result.links[
                `${categoryObj.name} Hospitals in Ahmedabad`
              ] = `/hospitals/${categorySlugString}/ahmedabad`;
              result.links[
                `${categoryObj.name} Hospitals in Kolkata`
              ] = `/hospitals/${categorySlugString}/kolkata`;
              result.links[
                `${categoryObj.name} Hospitals in Noida`
              ] = `/hospitals/${categorySlugString}/noida`;
              result.links[
                `${categoryObj.name} Hospitals in Gurgaon`
              ] = `/hospitals/${categorySlugString}/gurgaon`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.TURKEY
            ) {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Istanbul`
              ] = `/hospitals/${categorySlugString}/istanbul`;
              result.links[
                `${categoryObj.name} Hospitals in Ankara`
              ] = `/hospitals/${categorySlugString}/ankara`;
              result.links[
                `${categoryObj.name} Hospitals in Antalya`
              ] = `/hospitals/${categorySlugString}/antalya`;
              result.links[
                `${categoryObj.name} Hospitals in Bursa`
              ] = `/hospitals/${categorySlugString}/bursa`;
              result.links[
                `${categoryObj.name} Hospitals in Izmir`
              ] = `/hospitals/${categorySlugString}/izmir`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.THAILAND
            ) {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Bangkok`
              ] = `/hospitals/${categorySlugString}/bangkok`;
            } else {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Dubai`
              ] = `/hospitals/${categorySlugString}/dubai`;
              result.links[
                `${categoryObj.name} Hospitals in Abu Dhabi`
              ] = `/hospitals/${categorySlugString}/abu-dhabi`;
            }
          } else {
            if (
              !city_state_country ||
              city_state_country === COUNTRY_ID.INDIA
            ) {
              result.links[`Hospitals in Mumbai`] = `/hospitals/mumbai`;
              result.links[`Hospitals in Delhi`] = `/hospitals/delhi`;
              result.links[`Hospitals in Bangalore`] = `/hospitals/bangalore`;
              result.links[`Hospitals in Chennai`] = `/hospitals/chennai`;
              result.links[`Hospitals in Hyderabad`] = `/hospitals/hyderabad`;
              result.links[`Hospitals in Pune`] = `/hospitals/pune`;
              result.links[`Hospitals in Ahmedabad`] = `/hospitals/ahmedabad`;
              result.links[`Hospitals in Kolkata`] = `/hospitals/kolkata`;
              result.links[`Hospitals in Noida`] = `/hospitals/noida`;
              result.links[`Hospitals in Gurgaon`] = `/hospitals/gurgaon`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.TURKEY
            ) {
              result.links[`Hospitals in Istanbul`] = `/hospitals/istanbul`;
              result.links[`Hospitals in Ankara`] = `/hospitals/ankara`;
              result.links[`Hospitals in Antalya`] = `/hospitals/antalya`;
              result.links[`Hospitals in Bursa`] = `/hospitals/bursa`;
              result.links[`Hospitals in Izmir`] = `/hospitals/izmir`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.THAILAND
            ) {
              result.links[`Hospitals in Bangkok`] = `/hospitals/bangkok`;
            } else if (
              city_state_country &&
              city_state_country === COUNTRY_ID.UNITED_ARAB_EMIRATES
            ) {
              result.links[`Hospitals in Dubai`] = `/hospitals/dubai`;
              result.links[`Hospitals in Abu Dhabi`] = `/hospitals/abu-dhabi`;
            }
          }
        }
      }
      if (_.toLower(pageType).indexOf(_.toLower(ENTITY.CITY)) > -1) {
        const countryId: number = (
          await this.locationRepo.getCountryIdFromCityId(city_state_country)
        )?.id;

        const cityObj: {
          city_name: string;
        } = await this.locationRepo.getCityById(city_state_country);

        if (_.toLower(pageType).indexOf(_.toLower(facilityTypes.CLINIC)) >= 0) {
          if (
            [
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            if (countryId === COUNTRY_ID.INDIA) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.MUMBAI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Mumbai`
                ] = `/clinics/${categorySlugString}/mumbai`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DELHI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Delhi`
                ] = `/clinics/${categorySlugString}/delhi`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGALORE.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Bangalore`
                ] = `/clinics/${categorySlugString}/bangalore`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.CHENNAI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Chennai`
                ] = `/clinics/${categorySlugString}/chennai`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.HYDERABAD.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Hyderabad`
                ] = `/clinics/${categorySlugString}/hyderabad`;

              if (
                cityObj?.city_name !== _.startCase(CITY_NAME.PUNE.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Pune`
                ] = `/clinics/${categorySlugString}/pune`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.AHMEDABAD.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Ahmedabad`
                ] = `/clinics/${categorySlugString}/ahmedabad`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.KOLKATA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Kolkata`
                ] = `/clinics/${categorySlugString}/kolkata`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.NOIDA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Noida`
                ] = `/clinics/${categorySlugString}/noida`;

              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.GURGAON.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Gurgaon`
                ] = `/clinics/${categorySlugString}/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ISTANBUL.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Istanbul`
                ] = `/clinics/${categorySlugString}/istanbul`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANKARA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Ankara`
                ] = `/clinics/${categorySlugString}/ankara`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANTALYA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Antalya`
                ] = `/clinics/${categorySlugString}/antalya`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BURSA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Bursa`
                ] = `/clinics/${categorySlugString}/bursa`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.IZMIR.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Izmir`
                ] = `/clinics/${categorySlugString}/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGKOK.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Bangkok`
                ] = `/clinics/${categorySlugString}/bangkok`;
            } else if (countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DUBAI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Dubai`
                ] = `/clinics/${categorySlugString}/dubai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ABU_DHABI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} clinics in Abu Dhabi`
                ] = `/clinics/${categorySlugString}/abu-dhabi`;
            }
          } else {
            if (countryId === COUNTRY_ID.INDIA) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.MUMBAI.toLowerCase())
              )
                result.links[`Clinics in Mumbai`] = `/clinics/mumbai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DELHI.toLowerCase())
              )
                result.links[`Clinics in Delhi`] = `/clinics/delhi`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGALORE.toLowerCase())
              )
                result.links[`Clinics in Bangalore`] = `/clinics/bangalore`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.CHENNAI.toLowerCase())
              )
                result.links[`Clinics in Chennai`] = `/clinics/chennai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.HYDERABAD.toLowerCase())
              )
                result.links[`Clinics in Hyderabad`] = `/clinics/hyderabad`;
              if (
                cityObj?.city_name !== _.startCase(CITY_NAME.PUNE.toLowerCase())
              )
                result.links[`Clinics in Pune`] = `/clinics/pune`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.AHMEDABAD.toLowerCase())
              )
                result.links[`Clinics in Ahmedabad`] = `/clinics/ahmedabad`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.KOLKATA.toLowerCase())
              )
                result.links[`Clinics in Kolkata`] = `/clinics/kolkata`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.NOIDA.toLowerCase())
              )
                result.links[`Clinics in Noida`] = `/clinics/noida`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.GURGAON.toLowerCase())
              )
                result.links[`Clinics in Gurgaon`] = `/clinics/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ISTANBUL.toLowerCase())
              )
                result.links[`Clinics in Istanbul`] = `/clinics/istanbul`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANKARA.toLowerCase())
              )
                result.links[`Clinics in Ankara`] = `/clinics/ankara`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANTALYA.toLowerCase())
              )
                result.links[`Clinics in Antalya`] = `/clinics/antalya`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BURSA.toLowerCase())
              )
                result.links[`Clinics in Bursa`] = `/clinics/bursa`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.IZMIR.toLowerCase())
              )
                result.links[`Clinics in Izmir`] = `/clinics/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGKOK.toLowerCase())
              )
                result.links[`Clinics in Bangkok`] = `/clinics/bangkok`;
            } else if (countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DUBAI.toLowerCase())
              )
                result.links[`Clinics in Dubai`] = `/clinics/dubai`;
              if (
                cityObj?.city_name !==
                _.startCase(
                  CITY_NAME.ABU_DHABI.replace(/_/g, " ").toLowerCase()
                )
              )
                result.links[`Clinics in Abu Dhabi`] = `/clinics/abu-dhabi`;
            }
          }
        }

        if (
          _.toLower(pageType).indexOf(_.toLower(facilityTypes.HOSPITAL)) >= 0
        ) {
          if (
            [
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            if (countryId === COUNTRY_ID.INDIA) {
              let categorySlugString: string = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.MUMBAI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Mumbai`
                ] = `/hospitals/${categorySlugString}/mumbai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DELHI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Delhi`
                ] = `/hospitals/${categorySlugString}/delhi`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGALORE.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Bangalore`
                ] = `/hospitals/${categorySlugString}/bangalore`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.CHENNAI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Chennai`
                ] = `/hospitals/${categorySlugString}/chennai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.HYDERABAD.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Hyderabad`
                ] = `/hospitals/${categorySlugString}/hyderabad`;
              if (
                cityObj?.city_name !== _.startCase(CITY_NAME.PUNE.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Pune`
                ] = `/hospitals/${categorySlugString}/pune`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.AHMEDABAD.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Ahmedabad`
                ] = `/hospitals/${categorySlugString}/ahmedabad`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.KOLKATA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Kolkata`
                ] = `/hospitals/${categorySlugString}/kolkata`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.NOIDA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Noida`
                ] = `/hospitals/${categorySlugString}/noida`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.GURGAON.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Gurgaon`
                ] = `/hospitals/${categorySlugString}/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              let categorySlugString: string = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ISTANBUL.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Istanbul`
                ] = `/hospitals/${categorySlugString}/istanbul`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANKARA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Ankara`
                ] = `/hospitals/${categorySlugString}/ankara`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANTALYA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Antalya`
                ] = `/hospitals/${categorySlugString}/antalya`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BURSA.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Bursa`
                ] = `/hospitals/${categorySlugString}/bursa`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.IZMIR.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Izmir`
                ] = `/hospitals/${categorySlugString}/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              let categorySlugString: string = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGKOK.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Bangkok`
                ] = `/hospitals/${categorySlugString}/bangkok`;
            } else {
              let categorySlugString: string = categoryObj?.slug;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DUBAI.toLowerCase())
              )
                result.links[
                  `${categoryObj.name} Hospitals in Dubai`
                ] = `/hospitals/${categorySlugString}/dubai`;
              if (
                cityObj?.city_name !==
                _.startCase(
                  CITY_NAME.ABU_DHABI.toLowerCase().replace(/_/g, " ")
                )
              )
                result.links[
                  `${categoryObj.name} Hospitals in Abu Dhabi`
                ] = `/hospitals/${categorySlugString}/abu-dhabi`;
            }
          } else {
            if (countryId === COUNTRY_ID.INDIA) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.MUMBAI.toLowerCase())
              )
                result.links[`Hospitals in Mumbai`] = `/hospitals/mumbai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DELHI.toLowerCase())
              )
                result.links[`Hospitals in Delhi`] = `/hospitals/delhi`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGALORE.toLowerCase())
              )
                result.links[`Hospitals in Bangalore`] = `/hospitals/bangalore`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.CHENNAI.toLowerCase())
              )
                result.links[`Hospitals in Chennai`] = `/hospitals/chennai`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.HYDERABAD.toLowerCase())
              )
                result.links[`Hospitals in Hyderabad`] = `/hospitals/hyderabad`;
              if (
                cityObj?.city_name !== _.startCase(CITY_NAME.PUNE.toLowerCase())
              )
                result.links[`Hospitals in Pune`] = `/hospitals/pune`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.AHMEDABAD.toLowerCase())
              )
                result.links[`Hospitals in Ahmedabad`] = `/hospitals/ahmedabad`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.KOLKATA.toLowerCase())
              )
                result.links[`Hospitals in Kolkata`] = `/hospitals/kolkata`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.NOIDA.toLowerCase())
              )
                result.links[`Hospitals in Noida`] = `/hospitals/noida`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.GURGAON.toLowerCase())
              )
                result.links[`Hospitals in Gurgaon`] = `/hospitals/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ISTANBUL.toLowerCase())
              )
                result.links[`Hospitals in Istanbul`] = `/hospitals/istanbul`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANKARA.toLowerCase())
              )
                result.links[`Hospitals in Ankara`] = `/hospitals/ankara`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.ANTALYA.toLowerCase())
              )
                result.links[`Hospitals in Antalya`] = `/hospitals/antalya`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BURSA.toLowerCase())
              )
                result.links[`Hospitals in Bursa`] = `/hospitals/bursa`;
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.IZMIR.toLowerCase())
              )
                result.links[`Hospitals in Izmir`] = `/hospitals/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.BANGKOK.toLowerCase())
              )
                result.links[`Hospitals in Bangkok`] = `/hospitals/bangkok`;
            } else if (countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
              if (
                cityObj?.city_name !==
                _.startCase(CITY_NAME.DUBAI.toLowerCase())
              )
                result.links[`Hospitals in Dubai`] = `/hospitals/dubai`;
              if (
                cityObj?.city_name !==
                _.startCase(
                  CITY_NAME.ABU_DHABI.toLowerCase().replace(/_/g, " ")
                )
              )
                result.links[`Hospitals in Abu Dhabi`] = `/hospitals/abu-dhabi`;
            }
          }
        }
      }
      if (_.toLower(pageType).indexOf(_.toLower(ENTITY.STATE)) > -1) {
        const countryId = (
          await this.locationRepo.getCountryIdFromStateId(city_state_country)
        )?.id;
        if (_.toLower(pageType).indexOf(_.toLower(facilityTypes.CLINIC)) >= 0) {
          if (
            [
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            if (countryId === COUNTRY_ID.INDIA) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Mumbai`
              ] = `/clinics/${categorySlugString}/mumbai`;
              result.links[
                `${categoryObj.name} clinics in Delhi`
              ] = `/clinics/${categorySlugString}/delhi`;
              result.links[
                `${categoryObj.name} clinics in Bangalore`
              ] = `/clinics/${categorySlugString}/bangalore`;
              result.links[
                `${categoryObj.name} clinics in Chennai`
              ] = `/clinics/${categorySlugString}/chennai`;
              result.links[
                `${categoryObj.name} clinics in Hyderabad`
              ] = `/clinics/${categorySlugString}/hyderabad`;
              result.links[
                `${categoryObj.name} clinics in Pune`
              ] = `/clinics/${categorySlugString}/pune`;
              result.links[
                `${categoryObj.name} clinics in Ahmedabad`
              ] = `/clinics/${categorySlugString}/ahmedabad`;
              result.links[
                `${categoryObj.name} clinics in Kolkata`
              ] = `/clinics/${categorySlugString}/kolkata`;
              result.links[
                `${categoryObj.name} clinics in Noida`
              ] = `/clinics/${categorySlugString}/noida`;
              result.links[
                `${categoryObj.name} clinics in Gurgaon`
              ] = `/clinics/${categorySlugString}/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Istanbul`
              ] = `/clinics/${categorySlugString}/istanbul`;
              result.links[
                `${categoryObj.name} clinics in Ankara`
              ] = `/clinics/${categorySlugString}/ankara`;
              result.links[
                `${categoryObj.name} clinics in Antalya`
              ] = `/clinics/${categorySlugString}/antalya`;
              result.links[
                `${categoryObj.name} clinics in Bursa`
              ] = `/clinics/${categorySlugString}/bursa`;
              result.links[
                `${categoryObj.name} clinics in Izmir`
              ] = `/clinics/${categorySlugString}/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Bangkok`
              ] = `/clinics/${categorySlugString}/bangkok`;
            } else if (countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
              let categorySlugString: string | undefined = categoryObj?.slug;
              result.links[
                `${categoryObj.name} clinics in Dubai`
              ] = `/clinics/${categorySlugString}/dubai`;
              result.links[
                `${categoryObj.name} clinics in Abu Dhabi`
              ] = `/clinics/${categorySlugString}/abu-dhabi`;
            }
          } else {
            if (countryId === COUNTRY_ID.INDIA) {
              result.links[`Clinics in Mumbai`] = `/clinics/mumbai`;
              result.links[`Clinics in Delhi`] = `/clinics/delhi`;
              result.links[`Clinics in Bangalore`] = `/clinics/bangalore`;
              result.links[`Clinics in Chennai`] = `/clinics/chennai`;
              result.links[`Clinics in Hyderabad`] = `/clinics/hyderabad`;
              result.links[`Clinics in Pune`] = `/clinics/pune`;
              result.links[`Clinics in Ahmedabad`] = `/clinics/ahmedabad`;
              result.links[`Clinics in Kolkata`] = `/clinics/kolkata`;
              result.links[`Clinics in Noida`] = `/clinics/noida`;
              result.links[`Clinics in Gurgaon`] = `/clinics/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              result.links[`Clinics in Istanbul`] = `/clinics/istanbul`;
              result.links[`Clinics in Ankara`] = `/clinics/ankara`;
              result.links[`Clinics in Antalya`] = `/clinics/antalya`;
              result.links[`Clinics in Bursa`] = `/clinics/bursa`;
              result.links[`Clinics in Izmir`] = `/clinics/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              result.links[`Clinics in Bangkok`] = `/clinics/bangkok`;
            } else if (countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
              result.links[`Clinics in Dubai`] = `/clinics/dubai`;
              result.links[`Clinics in Abu Dhabi`] = `/clinics/abu-dhabi`;
            }
          }
        }

        if (
          _.toLower(pageType).indexOf(_.toLower(facilityTypes.HOSPITAL)) >= 0
        ) {
          if (
            [
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            if (countryId === COUNTRY_ID.INDIA) {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Mumbai`
              ] = `/hospitals/${categorySlugString}/mumbai`;
              result.links[
                `${categoryObj.name} Hospitals in Delhi`
              ] = `/hospitals/${categorySlugString}/delhi`;
              result.links[
                `${categoryObj.name} Hospitals in Bangalore`
              ] = `/hospitals/${categorySlugString}/bangalore`;
              result.links[
                `${categoryObj.name} Hospitals in Chennai`
              ] = `/hospitals/${categorySlugString}/chennai`;
              result.links[
                `${categoryObj.name} Hospitals in Hyderabad`
              ] = `/hospitals/${categorySlugString}/hyderabad`;
              result.links[
                `${categoryObj.name} Hospitals in Pune`
              ] = `/hospitals/${categorySlugString}/pune`;
              result.links[
                `${categoryObj.name} Hospitals in Ahmedabad`
              ] = `/hospitals/${categorySlugString}/ahmedabad`;
              result.links[
                `${categoryObj.name} Hospitals in Kolkata`
              ] = `/hospitals/${categorySlugString}/kolkata`;
              result.links[
                `${categoryObj.name} Hospitals in Noida`
              ] = `/hospitals/${categorySlugString}/noida`;
              result.links[
                `${categoryObj.name} Hospitals in Gurgaon`
              ] = `/hospitals/${categorySlugString}/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Istanbul`
              ] = `/hospitals/${categorySlugString}/istanbul`;
              result.links[
                `${categoryObj.name} Hospitals in Ankara`
              ] = `/hospitals/${categorySlugString}/ankara`;
              result.links[
                `${categoryObj.name} Hospitals in Antalya`
              ] = `/hospitals/${categorySlugString}/antalya`;
              result.links[
                `${categoryObj.name} Hospitals in Bursa`
              ] = `/hospitals/${categorySlugString}/bursa`;
              result.links[
                `${categoryObj.name} Hospitals in Izmir`
              ] = `/hospitals/${categorySlugString}/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Bangkok`
              ] = `/hospitals/${categorySlugString}/bangkok`;
            } else {
              let categorySlugString: string = categoryObj?.slug;
              result.links[
                `${categoryObj.name} Hospitals in Dubai`
              ] = `/hospitals/${categorySlugString}/dubai`;
              result.links[
                `${categoryObj.name} Hospitals in Abu Dhabi`
              ] = `/hospitals/${categorySlugString}/abu-dhabi`;
            }
          } else {
            if (countryId === COUNTRY_ID.INDIA) {
              result.links[`Hospitals in Mumbai`] = `/hospitals/mumbai`;
              result.links[`Hospitals in Delhi`] = `/hospitals/delhi`;
              result.links[`Hospitals in Bangalore`] = `/hospitals/bangalore`;
              result.links[`Hospitals in Chennai`] = `/hospitals/chennai`;
              result.links[`Hospitals in Hyderabad`] = `/hospitals/hyderabad`;
              result.links[`Hospitals in Pune`] = `/hospitals/pune`;
              result.links[`Hospitals in Ahmedabad`] = `/hospitals/ahmedabad`;
              result.links[`Hospitals in Kolkata`] = `/hospitals/kolkata`;
              result.links[`Hospitals in Noida`] = `/hospitals/noida`;
              result.links[`Hospitals in Gurgaon`] = `/hospitals/gurgaon`;
            } else if (countryId === COUNTRY_ID.TURKEY) {
              result.links[`Hospitals in Istanbul`] = `/hospitals/istanbul`;
              result.links[`Hospitals in Ankara`] = `/hospitals/ankara`;
              result.links[`Hospitals in Antalya`] = `/hospitals/antalya`;
              result.links[`Hospitals in Bursa`] = `/hospitals/bursa`;
              result.links[`Hospitals in Izmir`] = `/hospitals/izmir`;
            } else if (countryId === COUNTRY_ID.THAILAND) {
              result.links[`Hospitals in Bangkok`] = `/hospitals/bangkok`;
            } else if (countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
              result.links[`Hospitals in Dubai`] = `/hospitals/dubai`;
              result.links[`Hospitals in Abu Dhabi`] = `/hospitals/abu-dhabi`;
            }
          }
        }
      }
      if (_.toLower(pageType).indexOf(_.toLower(ENTITY.AREA)) > -1) {
        {
          const cityObj: {
            id: number;
            city_name: string;
          } = await this.cityRepo.getCityById(city_state_country);

          const countryId: number = (
            await this.locationRepo.getCountryIdFromCityId(cityObj?.id)
          )?.id;

          if (!countryId || countryId === COUNTRY_ID.INDIA) {
            result.links[`Hospitals in Mumbai`] = `/hospitals/mumbai`;
            result.links[`Hospitals in Delhi`] = `/hospitals/delhi`;
            result.links[`Hospitals in Bangalore`] = `/hospitals/bangalore`;
            result.links[`Hospitals in Chennai`] = `/hospitals/chennai`;
            result.links[`Hospitals in Hyderabad`] = `/hospitals/hyderabad`;
            result.links[`Hospitals in Pune`] = `/hospitals/pune`;
            result.links[`Hospitals in Ahmedabad`] = `/hospitals/ahmedabad`;
            result.links[`Hospitals in Kolkata`] = `/hospitals/kolkata`;
            result.links[`Hospitals in Noida`] = `/hospitals/noida`;
            result.links[`Hospitals in Gurgaon`] = `/hospitals/gurgaon`;
          } else if (countryId && countryId === COUNTRY_ID.TURKEY) {
            result.links[`Hospitals in Istanbul`] = `/hospitals/istanbul`;
            result.links[`Hospitals in Ankara`] = `/hospitals/ankara`;
            result.links[`Hospitals in Antalya`] = `/hospitals/antalya`;
            result.links[`Hospitals in Bursa`] = `/hospitals/bursa`;
            result.links[`Hospitals in Izmir`] = `/hospitals/izmir`;
          } else if (countryId && countryId === COUNTRY_ID.THAILAND) {
            result.links[`Hospitals in Bangkok`] = `/hospitals/bangkok`;
          } else if (
            countryId &&
            countryId === COUNTRY_ID.UNITED_ARAB_EMIRATES
          ) {
            result.links[`Hospitals in Dubai`] = `/hospitals/dubai`;
            result.links[`Hospitals in Abu Dhabi`] = `/hospitals/abu-dhabi`;
          }
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getSlugOfLocationType(
    pageType: string,
    cityStateCountry: number,
    area: {
      id: number;
    }
  ) {
    try {
      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf(),
        ].includes(pageType)
      )
        return this.slugRepo.getSlugOfCountry(cityStateCountry);

      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_STATE_LISTING.valueOf(),
        ].includes(pageType)
      )
        return this.slugRepo.getSlugOfState(cityStateCountry);

      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CITY_LISTING.valueOf(),
        ].includes(pageType)
      )
        return this.slugRepo.getSlugOfCity(cityStateCountry);

      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_AREA_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_AREA_LISTING.valueOf(),
        ].includes(pageType)
      )
        return this.slugRepo.getSlugOfArea(area.id);
    } catch (error) {
      throw error;
    }
  }

  async getFaq(pageType: string, category: { id: number }) {
    try {
      const Label = "Frequently Asked Questions";
      if (category?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getFaq.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getFaq.name);
          if (
            [
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),

              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
              FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf(),
              FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf(),
            ].includes(pageType)
          ) {
            let faq = getQueryManager()
              .createQueryBuilder(Faq, "faq")
              .select(["faq.question AS question", "faq.answer AS answer"])
              .where("faq.id = catfaq.faq_id")
              .andWhere("faq.status_id = 1");
            if (
              [
                FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
                FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),

                FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
                FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              if (category?.id) {
                faq = faq.leftJoin(
                  CategoryFaq,
                  "catfaq",
                  "catfaq.category_id = :categoryId",
                  { categoryId: category.id }
                );

                // .leftJoin(
                // Taggable,
                // "taggable",
                // "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
                // )
                // .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
                // .where("tag.owner_type != 'City'");
              }
            } else if (
              [
                FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
                FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              if (category?.id) {
                faq = faq.innerJoin(
                  CategoryFaq,
                  "catfaq",
                  "catfaq.category_id = :categoryId",
                  { categoryId: category.id }
                );
                // .leftJoin(
                // Taggable,
                // "taggable",
                // "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
                // )
                // .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
                // .where("tag.owner_type = 'City'")
                // .andWhere("tag.owner_id != :cityId", {
                // cityId: cityStateCountry,
                // });
              }
            } else if (
              pageType === FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf()
            ) {
              faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Hospitals In India'");
            } else if (
              pageType === FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf()
            ) {
              faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Clinics In India'");
            }
            await redisClient.set(
              `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}`,
              JSON.stringify({
                label: Label,
                data: await faq.limit(10).getRawMany(),
              }),
              {
                EX: EXPIRY.FOURTEEN_DAYS, // 15 days
              }
            );
            return { label: Label, data: await faq.limit(10).getRawMany() };
          }
        }
      } else return { label: Label, data: [] };
    } catch (error) {
      throw error;
    }
  }

  async leadFormSource(
    listingType: string,
    categoryObj: {
      name: string;
      facility_listing_type: string;
      id: number;
    },
    cityStateCountrySlug: {
      slug: string;
    }
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryObj?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${listingType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}:${cityStateCountrySlug}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.leadFormSource.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.leadFormSource.name);
        let category = "";
        let type = "";
        let location = "";
        if (
          [
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),

            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(listingType)
        ) {
          category = categoryObj.name;
          const categoryType: any = categoryObj.facility_listing_type;
          type = [facilityTypes.HOSPITAL, facilityTypes.CLINIC].includes(
            categoryType
          )
            ? categoryType
            : "Center";
          location = cityStateCountrySlug
            ? _.capitalize(cityStateCountrySlug.slug)
            : "India";
        } else if (
          [
            FACILITYLISTINGTYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_COUNTRY_LISTING.valueOf(),
          ].includes(listingType)
        ) {
          type =
            listingType.indexOf(facilityTypes.CLINIC) === -1
              ? facilityTypes.HOSPITAL
              : facilityTypes.CLINIC;
          location = cityStateCountrySlug
            ? _.capitalize(cityStateCountrySlug.slug)
            : "India";
        } else if (
          [
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          ].includes(listingType)
        ) {
          type =
            listingType.indexOf(facilityTypes.CLINIC) === -1
              ? facilityTypes.HOSPITAL
              : facilityTypes.CLINIC;
          category = categoryObj.name;
          location = cityStateCountrySlug
            ? _.capitalize(cityStateCountrySlug.slug)
            : "India";
        } else if (
          [
            FACILITYLISTINGTYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_AREA_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_AREA_LISTING.valueOf(),
          ].includes(listingType)
        ) {
          type =
            listingType.indexOf(facilityTypes.CLINIC) === -1
              ? facilityTypes.HOSPITAL
              : facilityTypes.CLINIC;
          location =
            listingType.indexOf(_.toLower(ENTITY.AREA)) !== -1
              ? _.capitalize(cityStateCountrySlug.slug) + ", "
              : "" + _.capitalize(cityStateCountrySlug.slug);
        } else if (
          listingType === FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf()
        ) {
          type = facilityTypes.HOSPITAL;
          location = "India";
        } else if (listingType === FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf()) {
          type = facilityTypes.CLINIC;
          location = "India";
        } else if (
          listingType === FACILITYLISTINGTYPE.HOSPITAL_STATE_LISTING.valueOf()
        ) {
          type = facilityTypes.HOSPITAL;
          location = _.capitalize(cityStateCountrySlug.slug);
        }
        let metaData = {
          category,
          type,
          location,
        };
        const result: {
          source: string;
          service: null | string;
          specialization: {
            id: number | null;
            name: string | null;
          };
        } = await this.getLeadFormSource(metaData, listingType, categoryObj);
        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryObj?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${listingType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}:${cityStateCountrySlug}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getLeadFormSource(
    metaData: { category: string; type: string; location: string },
    listingType: string,
    category: {
      name: string;
      facility_listing_type: string;
      id: number;
    }
  ) {
    try {
      let leadFormSource = {
        source: "",
        service: null,
        specialization: {
          id: null,
          name: "",
        },
      };

      const categoryName = _.capitalize(metaData.category);
      const type = _.capitalize(metaData.type);
      const location = _.capitalize(metaData.location);
      const lfs1 = categoryName ? `${categoryName}-` : "";
      const lfs2 = type ? `${type}s-` : "hospital-or-clinic-";
      const lfs3 = location ? `in-${location}` : "";
      const lfs = lfs1 + lfs2 + lfs3;

      leadFormSource.source = lfs;

      if (category) {
        let specializationIds =
          await this.categoryRepo.getCategorySpecializationIds(category?.id);
        const OwnerIds = await getQueryManager()
          .createQueryBuilder(Specialization, "sp")
          .select(["sp.id AS id,sp.adjective AS adjective"])
          .where("id=:spec_id", { spec_id: specializationIds[0] })
          .getRawMany();
        const specializationOwnersIds = OwnerIds.map((obj) => {
          return { id: obj.id, name: obj.adjective };
        });
        if (
          [
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),

            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(listingType)
        ) {
          if (specializationIds.length >= 1) {
            leadFormSource.specialization = {
              id: specializationOwnersIds[0].id,
              name: specializationOwnersIds[0].name,
            };
          }
        }
      }
      return leadFormSource;
    } catch (err) {
      throw err;
    }
  }

  async leadTemplatesofListing(customPage: Page) {
    try {
      const idsArr = customPage?.meta_data?.lead_forms || [];
      const result =
        idsArr && Object.values(idsArr).length > 0
          ? await this.leadRepository.getLeadTemplates(idsArr)
          : [];
      return { order: idsArr, data: result };
    } catch (err) {
      throw err;
    }
  }

  getBreadcrumbsOfListing(
    pageType: string,
    category: {
      name: string | undefined;
      parent_id: number;
      slug: string;
    },
    cityStateCountry: Slug | null | undefined
  ) {
    try {
      const breadcrumbs: {
        [key: string]: string;
      } = {};
      breadcrumbs["Home"] = "/";
      if (pageType === FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf()) {
        breadcrumbs["Hospitals"] = "/hospitals";
      }
      if (pageType === FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf()) {
        breadcrumbs["Clinics"] = "/clinics";
      }
      let categoryName = "";
      if (category?.name) {
        categoryName = _.toLower(category?.name);
      }
      let categorySlugString = _.toLower(category?.slug);
      if (
        [FACILITYLISTINGTYPE.HOSPITAL_COUNTRY_LISTING.valueOf()].includes(
          pageType
        )
      ) {
        breadcrumbs[
          _.capitalize(cityStateCountry?.slug)
        ] = `/hospitals/${categorySlugString?.["slug"]}`;
      }
      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
        ].includes(pageType) &&
        _.capitalize(cityStateCountry?.slug) === "Turkey"
      ) {
        breadcrumbs[
          `Hospitals in ${_.capitalize(cityStateCountry?.slug)}`
        ] = `/hospitals/${cityStateCountry?.slug}`;
        if (category?.parent_id && category?.name) {
          breadcrumbs[
            _.capitalize(categoryName)
          ] = `/hospitals/${categoryName}/${cityStateCountry?.slug}`;
        }
        breadcrumbs[
          _.capitalize(categoryName)
        ] = `/hospitals/${categoryName}/${cityStateCountry?.slug}`;
      }
      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_AREA_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        breadcrumbs[
          `Hospitals in ${_.capitalize(cityStateCountry?.slug)}`
        ] = `/hospitals/${cityStateCountry?.slug}`;
        if (cityStateCountry && category?.name) {
          breadcrumbs[
            _.capitalize(cityStateCountry?.slug)
          ] = `/hospitals/${categoryName}/${cityStateCountry?.slug}`;
        }
      }
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_AREA_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        breadcrumbs["Clinics"] = "/clinics";

        breadcrumbs[
          `Clinics in ${_.capitalize(cityStateCountry?.slug)}`
        ] = `/clinics/${cityStateCountry?.slug}`;
        if (cityStateCountry && category?.name) {
          breadcrumbs[
            _.capitalize(cityStateCountry?.slug)
          ] = `/clinics/${categoryName}/${cityStateCountry?.slug}`;
        }
      }
      if (
        pageType ===
        FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf()
      ) {
        breadcrumbs["Hospitals"] = "/hospitals";
        if (category?.parent_id) {
          breadcrumbs[
            _.capitalize(categoryName)
          ] = `/hospitals/${categoryName}`;
        }
        breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
      }
      if (
        pageType === FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf()
      ) {
        let categoryModel = categoryName;
        breadcrumbs["Clinics"] = "/clinics";
        if (category?.parent_id) {
          breadcrumbs[
            _.capitalize(categoryModel)
          ] = `/clinics/${categoryName}/india`;
        }
        breadcrumbs[
          _.capitalize(categoryModel)
        ] = `/clinics/${categoryName}/india`;
      }
      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        breadcrumbs["Hospitals"] = "/hospitals";
        breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
        breadcrumbs[
          _.capitalize(cityStateCountry?.slug)
        ] = `/hospitals/${categoryName}/${cityStateCountry?.slug}`;
      }
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        breadcrumbs["Clinics"] = "/clinics";
        breadcrumbs[_.capitalize(categoryName)] = `/clinics/${categoryName}`;
        breadcrumbs[
          _.capitalize(cityStateCountry?.slug)
        ] = `/clinics/${categoryName}/${cityStateCountry?.slug}`;
      }
      return breadcrumbs;
    } catch (err) {
      throw err;
    }
  }

  // async getOpenStatus(meta_data) {
  // let todayDate = new Date();
  // /** For sorting open hours in order */
  // const Weekdays = [
  //     "Sunday",
  //     "Monday",
  //     "Tuesday",
  //     "Wednesday",
  //     "Thursday",
  //     "Friday",
  //     "Saturday",
  // ];
  // let todayDay = Weekdays[todayDate.getDay()];
  // let openHours = _.isEmpty(meta_data?.open_hours)
  //     ? null
  //     : meta_data?.open_hours;
  // let _24x7 = meta_data?.["24x7"];
  // if (!_24x7) {
  //     let sorted = {};
  //     if (openHours) {
  //       Weekdays.forEach((day: string) => {
  //         sorted[day] = openHours?.[day] || null;
  //       });
  //     }
  //     openHours = sorted;
  //     let openDays = Object.keys(openHours);
  //     /* CHECK IF OPENS TODAY */
  //     if (openDays.indexOf(todayDay) > -1) {
  //       let openingTimes: number[] = [];
  //       let closingTimes: number[] = [];

  //       for (let timeSlot in openHours[todayDay]) {
  //         openingTimes.push(parseInt(openHours[todayDay][timeSlot]?.open));
  //         closingTimes.push(parseInt(openHours[todayDay][timeSlot]?.close));
  //       }
  //       const CurrentTime = parseInt(
  //         todayDate
  //           .toLocaleString("en-US", {
  //             hour: "numeric",
  //             minute: "numeric",
  //             hour12: true,
  //           })
  //           .toLocaleLowerCase()
  //       );
  //       if (CurrentTime < Math.max(...closingTimes)) {
  //         let diffInNextOpenTime = 1440; // max value  =  no of minutes in 24hrs (i.e. 1440)
  //         let nextOpenTime;
  //         for (let index = 0; index < openingTimes.length; index++) {
  //           const openTime = openingTimes[index];
  //           if (
  //             openingTimes[index] <= CurrentTime &&
  //             CurrentTime < closingTimes[index]
  //           ) {
  //             // TODO (Find Difference)
  //             // let diffInMinutes = $current_time->diffInMinutes($closing_times[$i]);
  //             let diffInMinutes = 60;
  //             if (diffInMinutes < 60) {
  //               // less then 1hour before closing the facility
  //               return `Closes in ${diffInMinutes} ${
  //                 diffInMinutes > 1 ? "minutes" : "minute"
  //               }`;
  //             } else if (diffInMinutes < 120) {
  //               // less then 2 hours before closing the facility
  //               return `Open till `;
  //               // str_replace(':00', '', $closing_times[$i]->format('g:i a')); // using $open_hours to get beautified close time string.
  //             } else {
  //               return "Open Now";
  //             }
  //           } else {
  //             // data if the current time is not in any of the open slots
  //             if (openingTimes[index] > CurrentTime) {
  //               // TODO
  //               let diff = 0;
  //               // $_diff = $current_time->diffInMinutes($opening_times[$i]);
  //               if (diff < diffInNextOpenTime) {
  //                 diffInNextOpenTime = diff;
  //                 nextOpenTime = openingTimes[index];
  //               }
  //             }
  //           }
  //         }

  //         if (diffInNextOpenTime < 60) {
  //           // TODO
  //           // return 'Opens in ' .
  //           // $_diff_in_next_open_time .
  //           // ' ' .
  //           // ($_diff_in_next_open_time > 1 ? 'minutes' : 'minute');
  //         } else {
  //           // TODO
  //           // $_next_open_time = str_replace(':00', '', $_next_open_time->format('g:i a'));
  //           // return 'Opens at ' . $_next_open_time;
  //         }
  //         // If the current time matches a open time slot.
  //       } else {
  //         // TODO
  //         // return $this->nextAvailibilityStr($open_hours, $open_days);
  //       }
  //     } else {
  //       // TODO
  //       // return $this->nextAvailibilityStr($open_hours, $open_days);
  //     }
  // } else {
  //     return "Open 24x7";
  // }
  // }

  getFullAddressLine(
    address_line: string,
    additional_address_line: string,
    landmark: string
  ) {
    try {
      let fullAddress = address_line ? address_line : " ";

      if (additional_address_line && fullAddress.length > 0)
        fullAddress = `${fullAddress}, ${additional_address_line}`;

      if (additional_address_line && fullAddress.length === 0)
        fullAddress = `${additional_address_line}`;

      if (landmark && fullAddress.length > 0)
        fullAddress = `${fullAddress}, ${landmark}`;

      if (landmark && fullAddress.length === 0) fullAddress = `${landmark}`;

      return fullAddress;
    } catch (err) {
      throw err;
    }
  }
}
export default FacilityService;
