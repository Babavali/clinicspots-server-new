import { container } from "../loaders/container";
import _, { lowerCase, toLower } from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import { Specialization } from "../entity/specialization.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
import { Slug, Page, Facility, ServiceProvider, State, City } from "../entity";
import { PageOptionsDto } from "../dtos";
import { FACILITY_LISTING_TYPE } from "../utils/listingType.util";
import { Rating } from "../utils/enums/rating.enum";
import { getCanonicalUrl } from "../utils/canonical.util";
import { NotFound } from "../exceptions";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { Review } from "../entity/review.entity";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import {
  GetAreaEntity,
  GetCategoryEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
class FacilityService {
  protected facilityRepo = container.cradle.facilityRepo;
  protected doctorRepo = container.cradle.doctorRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected countryRepo = container.cradle.countryRepository;
  protected stateRepo = container.cradle.stateRepository;
  protected costRepo = container.cradle.costRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected areaRepo = container.cradle.areaRepo;
  protected specializationRepo = container.cradle.specializationRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected quesAnsService = container.cradle.quesAnsService;

  async addReview(facilitySlug: string, body: Review) {
    try {
      const facility = await this.slugRepo.getEntityBySlug(facilitySlug);
      if (
        body.rating === Rating.ONE ||
        body.rating === Rating.TWO ||
        body.rating === Rating.THREE ||
        body.rating === Rating.FOUR ||
        body.rating === Rating.FIVE
      ) {
        await this.facilityRepo.addReview(facility?.sluggable_id, body);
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

      let category: GetCategoryEntity = null;

      if (categorySlug) {
        category = await this.categoryRepo.getCategoryBySlug(categorySlug);
      }

      const facility = await this.slugRepo.getEntityBySlug(facilitySlug);

      const doctors = await this.facilityRepo.getDoctorsOfFacilityProfile(
        facility?.sluggable_id,
        category,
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
        return {
          ...doctor,
          experience: _.uniqBy(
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
          }),
          specializations: doctor?.specializations?.split(","),
          educations: doctor?.educations?.split(","),
          // experience: this.getDoctorExperience(doctor?.start_year),
          ratings: await this.doctorRepo.getDoctorRatings(doctor?.id),
        };
      });

      metaData.doctor_text = categorySlug
        ? `${category?.name} Doctor`
        : `Doctor`;
      metaData.facility_text = facilityData?.area
        ? `${facilityData?.name}, ${facilityData?.area?.name}, ${facilityData?.city?.name}`
        : `${facilityData?.name}, ${facilityData?.city?.name}`;
      const doctorsNameArray: string[] = [];
      doctors?.data.forEach((doctor: { full_name: string }) => {
        doctorsNameArray.push(doctor?.full_name);
      });
      // const country: {
      //   id: number;
      // } = await this.countryRepo.getCountryByCityId(facilityData?.city?.id);

      return {
        facility: facilityData,
        doctors,
        current_category: categorySlug ? category?.name : "All",
        title: customPage?.title
          ? customPage.title
          : `${metaData.doctor_text} List of ${metaData?.facility_text} - Appointments, Timings & Consultation Fee | ClinicSpots`,
        description: customPage?.description
          ? customPage?.description
          : `${metaData.doctor_text} List of ${
              metaData.facility_text
            } - ${doctorsNameArray.join(", ")}`,
        robots: this.getRobotsOfFacilityDoctorListing(customPage),
        canonical_url: getCanonicalUrl(xPublicUrl),
        page_heading: `${metaData.doctor_text} List of ${metaData?.facility_text}`,
        breadcrumbs: await this.getBreadCrumbsOfFacilityDoctorListing(
          facilityData,
          category
        ),
        categories: await this.getCategoriesOfFacility(facilityData),
        // nearby_facilities: await this.getNearbyFacilitiesOfProfile(
        //   facilityData
        // ),
        // location_based_links: await this.getCityBasedLinksForProfile(
        //   country.id,
        //   facilityData.type
        // ),
        category_based_links: await this.getCategoryBasedLinks(
          facilityData.city?.id
        ),
        // specialization_based_links:
        //   await this.getSpecializationLinksByLocationOfProfile(
        //     facilityData?.city?.id
        //   ),
      };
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
      categories.forEach((category) => {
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
    category: { name: string; slug: string } | null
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
      if (category?.name) {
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
      const citySlug = await this.cityRepo.getCityById(facility?.city_id);
      const areaSlug = await this.areaRepo.getAreaById(facility?.area_id);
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

  async profile(customPage: Page, xPublicUrl: string, facilitySlug: string) {
    try {
      if (facilitySlug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_SLUG}:${facilitySlug}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.profile.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.profile.name);

          const facility = await this.facilityRepo.profile(facilitySlug);

          if (!facility?.id) {
            throw new NotFound("Facility not found");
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
            (obj: { title: string; url: string; description: string }) =>
              obj.title
          ).map((stories) => {
            if (stories.url || stories.title || stories.description)
              return {
                url: stories.url,
                title: stories.title,
                description: stories.description,
              };
          });

          const facilityLogos = _.uniqBy(
            facility?.media,
            (obj: { name: string; purpose: string }) => obj.name
          ).filter((obj) => {
            return obj.purpose === "logo";
          });

          facility.logo =
            facilityLogos.length > 0
              ? {
                  url: getImageUrl(
                    facilityLogos?.[0]?.name,
                    "facility_profile_desktop"
                  ),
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
          const city = await this.cityRepo.getCityById(facility?.city_id);
          const area = await this.areaRepo.getAreaById(facility?.area_id);
          // const reviews: {
          //   reviews: Review[];
          // } = await this.facilityRepo.getFacilityReviews(facility?.id);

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
                  name: city?.name,
                  slug: city?.slug,
                }
              : null,
            area: area?.id
              ? {
                  name: area.name,
                  slug: area.slug,
                  nearby_localities: area.meta_data?.nearby_localities,
                }
              : null,
            amenities: await this.getFacilityAmenity(facility.id),
            specializations:
              await this.facilityRepo.getSpecializationsOfFacility(facility.id),
            doctors: await this.getDoctorsOfFacility(facility.id),
            // ratings: await this.facilityRepo.getFacilityRatings(facility?.id),
            // reviews: reviews?.reviews?.length > 0 ? reviews.reviews : null,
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
            citySlug: city?.slug!,
            facilityName: facility?.name,
            facilitySlug: facility?.slug,
          });

          const title: string = customPage?.title
            ? customPage.title
            : area?.id && city?.id
            ? `${facility?.name} in ${area.name}, ${city.name} | ClinicSpots`
            : `${facility?.name} in ${city?.name} | ClinicSpots`;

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

          const facilityResult = {
            facility: result,
            title,
            description,
            canonical_url: getCanonicalUrl(xPublicUrl),
            faqs: this.getRelatedFaqs(facility?.meta_data?.faqs),
            breadcrumbs,
            specialization_based_links:
              await this.getSpecializationLinksByLocationOfProfile(
                facility?.city_id
              ),
            category_based_links: await this.getCategoryBasedLinks(city?.id),
            location_based_links: await this.getTopCitiesBasedLinks(
              facility?.country_id,
              facility?.type
            ),
          };
          await redisClient.set(
            `${REDIS_KEYS.FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_SLUG}:${facilitySlug}`,
            JSON.stringify(facilityResult),
            {
              EX: EXPIRY.TWO_DAYS,
            }
          );

          return facilityResult;
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async getSpecializationLinksByLocationOfProfile(cityId: number) {
    try {
      const result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      if (cityId) {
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

          const city: {
            id: number;
            name: string;
            slug: string;
          } | null = await this.locationRepo.getCityById(cityId);

          const categories: GetCategoryEntity[] =
            await this.categoryRepo.getParentCategories();

          const categoryIds = categories?.map((category) => {
            if (category?.id) return category.id;
          });

          let specIds: number[] = [];

          for (let index = 0; index < categoryIds.length; index++) {
            const element = categoryIds[index];
            const result =
              await this.categoryRepo.getSpecializationIdsByCategoryId(element);
            if (result) specIds.push(...result);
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
              `${specialization.name}s in ${city?.name}`
            ] = `/${specialization.slug}/${city?.slug}`;
          });

          result.label = `Top ${
            Object.keys(result.links).length
          } Specializations in City`;

          await redisClient.set(
            `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getCategoryBasedLinks(cityId: number | undefined) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      if (cityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FACILITY_CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getCategoryBasedLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getCategoryBasedLinks.name);

          const city = await this.cityRepo.getCityById(cityId);

          const categories = await this.categoryRepo.getParentCategories();

          let categoryIds = categories.map((category) => {
            if (category) return category.id;
          });

          categoryIds = _.without(categoryIds, undefined);
          let specIds: number[] = [];

          for (let index = 0; index < categoryIds.length; index++) {
            const categoryId = categoryIds[index];
            const result =
              await this.categoryRepo.getSpecializationIdsByCategoryId(
                categoryId
              );

            if (result) specIds.push(...result);
          }

          // Remove duplicate specialization ids if present
          specIds = [...new Set(specIds)];

          const categoriesArr: {
            name: string;
            slug: string;
          }[] = await this.cityRepo.getCategoriesHavingFacilitiesByCityId(
            FACILITY_TYPE.HOSPITAL,
            cityId,
            specIds,
            //@ts-ignore
            categoryIds
          );

          for (let index = 0; index < categoriesArr.length; index++) {
            const category = categoriesArr[index];

            if (city?.id)
              result.links[
                `${category.name} Hospitals in ${city.name}`
              ] = `/hospitals/${category.slug}/${city.slug}`;

            if (Object.keys(result.links).length >= 10) break;
          }

          result.label = `Top ${
            Object.keys(result.links).length
          } Categories in City`;

          await redisClient.set(
            `${REDIS_KEYS.FACILITY_CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getTopCitiesBasedLinks(countryId: number, facilityType: string) {
    try {
      const result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FACILITY_TOP_CITIES_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getTopCitiesBasedLinks.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getTopCitiesBasedLinks.name);

        const topCities =
          await this.countryRepo.getTopCitiesHavingFacilitiesByCountryId(
            facilityType,
            countryId
          );

        if (topCities.length > 0) {
          for (let index = 0; index < topCities.length; index++) {
            const city = topCities[index];

            if (city)
              result.links[
                `Hospitals in ${city.name}`
              ] = `/hospitals/${city.slug}`;
          }
        }

        result.label = `Top ${
          Object.keys(result.links).length
        } Hospitals in Other Cities`;

        await redisClient.set(
          `${REDIS_KEYS.FACILITY_TOP_CITIES_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  // async getFacilityReviews(facilityId: number) {
  //   try {
  //     const reviews: {
  //       reviews: Review[];
  //     } = await this.facilityRepo.getFacilityReviews(facilityId);
  //     return reviews?.reviews?.length > 0 ? reviews?.reviews : null;
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  getRelatedFaqs(
    faqs: {
      question: string;
      answer: string;
    }[]
  ) {
    try {
      let result: { label: string; data: LooseObject[] } = {
        label: "Related Frequently Asked Questions",
        data: [],
      };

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

        result.data = Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [];
      }

      return result;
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
        facility.type,
        facility.city?.id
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

  async getDoctorsOfFacility(facilityId: number): Promise<LooseObject[]> {
    try {
      if (facilityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.GET_FACILITY_DOCTORS}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getDoctorsOfFacility.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getDoctorsOfFacility.name);

          const doctors = await this.facilityRepo.getDoctorsOfFacility(
            facilityId
          );

          const result = doctors.map((doctor) => {
            return {
              specializations: _.uniq(doctor.specializations).join(),
              educations: _.uniq(doctor.educations).join(),
              on_call: doctor.on_call === 1 ? true : false,
              visiting_hours: doctor.visiting_hours?.display,
              availability: this.getAvailabilityAttribute(
                doctor.visiting_hours
              ),
              ..._.omit(doctor, [
                "id",
                "first_name",
                "last_name",
                "specializations",
                "educations",
                "on_call",
                "visiting_hours",
                "availability",
              ]),
              full_name: `Dr. ${doctor.first_name} ${doctor.last_name}`.trim(),
              url: `/doctor/${doctor.slug}`,
              display_picture: doctor?.media
                ? {
                    url: getImageUrl(doctor.media, "facility_profile_desktop"),
                    alt_text: `${doctor.first_name}'s profile picture`,
                  }
                : {},
            };
          });

          await redisClient.set(
            `${REDIS_KEYS.GET_FACILITY_DOCTORS}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return result;
        }
      }

      return [];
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
      if (facilityType === FACILITY_TYPE.CLINIC) {
        breadcrumbs[FACILITY_TYPE.CLINIC] =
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
        breadcrumbs[FACILITY_TYPE.HOSPITAL] =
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

  async listing(
    customPage: Page,
    xPublicUrl: string,
    {
      pageType,
      category,
      cityStateCountryId,
      area,
    }: {
      pageType: string;
      category: GetCategoryEntity;
      cityStateCountryId: number;
      area: GetAreaEntity;
    },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      if (area && cityStateCountryId !== area?.city_id) {
        throw new NotFound("Area doesn't belong to city!");
      }

      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FACILITY_LISTING}:${ASSISTED_KEYS.X_PUBLIC_URL}#${xPublicUrl}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.listing.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.listing.name);

        const facilities = await this.facilityRepo.listing(
          customPage,
          {
            category,
            pageType,
            cityStateCountryId,
            area,
          },
          pageOptionsDto
        );

        let serializedFacilities: LooseObject[] = [];
        // let ratingsTotal: number = 0;
        // let ratingsCount: number = 0;

        if (facilities.data.length > 0) {
          serializedFacilities = await Promise.all(
            facilities.data.map(
              async (
                facility: Facility & {
                  phone: number;
                  page_meta: LooseObject;
                  doctors_count: number;
                  media: string;
                  city_name: string;
                  country_name: string;
                  area: { meta_data: LooseObject };
                }
              ) => {
                // const rating = await this.facilityRepo.getFacilityRatings(
                //   facility?.id
                // );

                // if (rating?.average_rating) {
                //   ratingsTotal += rating?.average_rating * rating?.rating_count;
                //   ratingsCount += rating?.rating_count;
                // }
                return {
                  type: facility.type,
                  name: facility.name,
                  established_in: facility.established_in,
                  website: facility.website,
                  beds: facility.beds,
                  ambulance: facility.ambulance,
                  slug: facility.slug,
                  calling_number: facility.phone || null,
                  emergency_number: facility?.emergency_number,
                  address_line: facility?.address_line,
                  additional_address_line: facility?.additional_address_line,
                  landmark: facility?.landmark,
                  full_address_line: this.getFullAddressLine(
                    facility?.address_line,
                    facility?.additional_address_line,
                    facility?.landmark
                  ),
                  text_info: facility.page_meta?.text_info || null,
                  url:
                    facility.type && facility.slug && facility.status_id == 1
                      ? `/${lowerCase(facility.type)}/${facility.slug}`
                      : null,
                  doctors_count: facility.doctors_count,
                  logo: facility?.media
                    ? {
                        url: getImageUrl(
                          facility.media,
                          "facility_profile_desktop"
                        ),
                        alt_text: `${facility.name}'s logo`,
                      }
                    : {
                        url: null,
                        alt_text: `${facility.name}'s logo`,
                      },
                  map_link:
                    facility.latitude && facility.longitude
                      ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility.latitude},${facility.longitude}`
                      : null,
                  // open_status: this.getOpenStatus(facility?.meta_data),
                  "24x7": facility.meta_data?.["24x7"] || false,
                  // TODO (function logic half done)
                  open_hours: {},
                  city: {
                    name: facility.city_name,
                  },
                  area: {
                    name: facility.area.name,
                    nearby_localities:
                      facility.area?.meta_data?.nearby_localities,
                  },
                  country: {
                    name: facility.country_name,
                  },
                  amenities: await this.getFacilityAmenity(facility.id),
                  // ratings: rating,
                };
              }
            )
          );
        }

        const cityStateCountry: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.getLocationById(
          pageType,
          cityStateCountryId,
          area
        );

        const listingResult = {
          facilities: serializedFacilities,
          // ratings: {
          //   average_rating: Math.round(100 * (ratingsTotal / ratingsCount)) / 100,
          //   rating_count: ratingsCount,
          // },
          listing_type: pageType,
          meta: facilities.meta,
          breadcrumbs: this.getBreadcrumbsOfListing(
            pageType,
            category,
            cityStateCountry
          ),
          faqs: await this.getRelatedFaq(pageType, category),
          bottom_content: {
            content: customPage?.meta_data?.bottom_content || null,
            button_text:
              customPage?.meta_data?.bottom_content_button_text || null,
          },
          top_content: {
            content: customPage?.meta_data?.top_content || null,
            button_text: customPage?.meta_data?.top_content_button_text || null,
          },
          page_heading: this.pageHeading(
            customPage,
            category,
            cityStateCountry,
            pageType
          ),
          description: this.description(
            customPage,
            category,
            cityStateCountry,
            facilities
          ),
          title: this.title(customPage, category, cityStateCountry, pageType),
          content_sections: this.contentSection(pageType),
          custom_links: this.getCustomLinks(customPage),
          lead_templates: await this.leadTemplatesofListing(customPage),
          canonical_url: getCanonicalUrl(xPublicUrl),
          robots: this.robots(customPage, pageOptionsDto, facilities),

          //* Internal Linking
          location_based_links: await this.getLocationBasedLinks(
            cityStateCountryId,
            pageType
          ),
          location_category_based_links:
            await this.getCategoryLocationBasedLinks(
              cityStateCountryId,
              pageType
            ),
          child_category_based_links: await this.getChildCategoryLocationLinks(
            cityStateCountryId,
            pageType,
            category
          ),
          specialization_doctors_based_links:
            await this.getSpecializationLinksByLocation(
              cityStateCountryId,
              pageType
            ),
          related_questions:
            await this.quesAnsService.relatedQuestionsByCategoryId(category),
          related_cost_pages: await this.relatedCostPages(
            category,
            cityStateCountryId,
            pageType,
            area
          ),
        };

        await redisClient.set(
          `${REDIS_KEYS.FACILITY_LISTING}:${ASSISTED_KEYS.X_PUBLIC_URL}#${xPublicUrl}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(listingResult),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );

        return listingResult;
      }
    } catch (error) {
      throw error;
    }
  }

  async getChildCategoryLocationLinks(
    cityStateCountryId: number,
    pageType: string,
    category: GetCategoryEntity
  ) {
    try {
      cityStateCountryId = cityStateCountryId || COUNTRY_ID.INDIA;

      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      enum location {
        COUNTRY = "COUNTRY",
        CITY = "CITY",
      }
      let locationType: location = location.COUNTRY;

      if (category?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CHILD_CATEGORY_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${cityStateCountryId}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getChildCategoryLocationLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.FACILITY,
            this.getChildCategoryLocationLinks.name
          );

          const childCategories = await this.categoryRepo.getChildCategories(
            category.id
          );

          if (
            _.toLower(pageType).indexOf(_.toLower(FACILITY_TYPE.CLINIC)) >= 0
          ) {
            if (
              [
                FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              locationType = location.CITY;

              const city = await this.locationRepo.getCityById(
                cityStateCountryId
              );

              if (city) {
                childCategories.forEach((category) => {
                  result.links[
                    `${category.name} Clinics in ${city.name}`
                  ] = `/clinics/${category.slug}/${city.slug}`;
                });
              }
            } else if (
              [
                FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
                FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              locationType = location.COUNTRY;

              const country = await this.countryRepo.getCountryById(
                cityStateCountryId
              );

              if (country?.id) {
                childCategories.forEach((category) => {
                  result.links[
                    `${category.name} Clinics in ${country.name}`
                  ] = `/clinics/${category.slug}/${country.slug}`;
                });
              }
            } else if (
              [FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf()].includes(
                pageType
              )
            ) {
              locationType = location.COUNTRY;

              const country = await this.stateRepo.getCountryByStateId(
                cityStateCountryId
              );

              if (country?.id) {
                childCategories.forEach((category) => {
                  result.links[
                    `${category.name} Clinics in ${country.name}`
                  ] = `/clinics/${category.slug}/${country.slug}`;
                });
              }
            }
          }

          if (
            _.toLower(pageType).indexOf(_.toLower(FACILITY_TYPE.HOSPITAL)) >= 0
          ) {
            if (
              [
                FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              locationType = location.CITY;

              const city = await this.locationRepo.getCityById(
                cityStateCountryId
              );

              if (city) {
                childCategories.forEach((category) => {
                  result.links[
                    `${category.name} Hospitals in ${city.name}`
                  ] = `/hospitals/${category.slug}/${city.slug}`;
                });
              }
            } else if (
              [
                FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
                FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
                FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              locationType = location.COUNTRY;

              const country = await this.countryRepo.getCountryById(
                cityStateCountryId
              );

              if (country?.id) {
                childCategories.forEach((category) => {
                  result.links[
                    `${category.name} Hospitals in ${country.name}`
                  ] = `/hospitals/${category.slug}/${country.slug}`;
                });
              }
            } else if (
              [FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf()].includes(
                pageType
              )
            ) {
              locationType = location.COUNTRY;

              const country = await this.stateRepo.getCountryByStateId(
                cityStateCountryId
              );

              if (country?.id) {
                childCategories.forEach((category) => {
                  result.links[
                    `${category.name} Hospitals in ${country.name}`
                  ] = `/hospitals/${category.slug}/${country.slug}`;
                });
              }
            }
          }

          result.label = `Top ${
            Object.keys(result.links).length
          } Child Category in ${_.capitalize(locationType)}`;

          await redisClient.set(
            `${REDIS_KEYS.CHILD_CATEGORY_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${cityStateCountryId}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getFacilityAmenity(facilityId: number) {
    try {
      if (facilityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.GET_FACILITY_AMENITY}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getFacilityAmenity.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getFacilityAmenity.name);

          let amenities: {
            service: string;
            category: string;
          }[] = await this.facilityRepo.getFacilityAmenity(facilityId);

          const result = _.mapValues(
            _.groupBy(amenities, "category"),
            (amenitiesArr) => {
              let serializedAmenties = _.uniqBy(
                amenitiesArr,
                function (amenity: { category: string; service: string }) {
                  return amenity.service;
                }
              );
              return serializedAmenties.map((amenity) => amenity?.service);
            }
          );

          await redisClient.set(
            `${REDIS_KEYS.GET_FACILITY_AMENITY}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return result;
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async getCategoryLocationBasedLinks(
    cityStateCountryId: number,
    pageType: string
  ) {
    try {
      enum location {
        COUNTRY = "COUNTRY",
        CITY = "CITY",
      }

      let locationType: location = location.COUNTRY;
      let facilityType: FACILITY_TYPE = FACILITY_TYPE.HOSPITAL;

      let result = {
        label: "",
        links: {},
      };

      if (_.toLower(pageType).indexOf(_.toLower(FACILITY_TYPE.CLINIC)) >= 0) {
        facilityType = FACILITY_TYPE.CLINIC;

        if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
          ].includes(pageType)
        ) {
          locationType = location.COUNTRY;

          const country = await this.countryRepo.getCountryById(
            cityStateCountryId || COUNTRY_ID.INDIA
          );
          const parentCategories =
            await this.categoryRepo.getParentCategories();

          if (parentCategories.length > 0 && country?.id) {
            for (let i = 0; i < 10; i++) {
              const category = parentCategories[i];

              if (category)
                result.links[
                  `${category.name} Clinics in ${country.name}`
                ] = `/clinics/${category.slug}/${country.slug}`;
            }
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          locationType = location.CITY;

          const city = await this.cityRepo.getCityById(cityStateCountryId);
          const parentCategories =
            await this.categoryRepo.getParentCategories();

          if (parentCategories.length > 0 && city?.id) {
            for (let i = 0; i < 10; i++) {
              const category = parentCategories[i];

              if (category)
                result.links[
                  `${category.name} Clinics in ${city.name}`
                ] = `/clinics/${category.slug}/${city.slug}`;
            }
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          // Do Nothing
        }
      } else if (
        _.toLower(pageType).indexOf(_.toLower(FACILITY_TYPE.HOSPITAL)) >= 0
      ) {
        facilityType = FACILITY_TYPE.HOSPITAL;

        if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
          ].includes(pageType)
        ) {
          locationType = location.COUNTRY;

          const country = await this.countryRepo.getCountryById(
            cityStateCountryId || COUNTRY_ID.INDIA
          );
          const parentCategories =
            await this.categoryRepo.getParentCategories();

          if (parentCategories.length > 0 && country?.id) {
            for (let i = 0; i < 10; i++) {
              const category = parentCategories[i];

              if (category)
                result.links[
                  `${category.name} Hospitals in ${country.name}`
                ] = `/hospitals/${category.slug}/${country.slug}`;
            }
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          locationType = location.CITY;

          const city = await this.cityRepo.getCityById(cityStateCountryId);

          const parentCategories =
            await this.categoryRepo.getParentCategories();

          if (parentCategories.length > 0 && city?.id) {
            for (let i = 0; i <= 10; i++) {
              const category = parentCategories[i];

              if (category)
                result.links[
                  `${category.name} Hospitals in ${city.name}`
                ] = `/hospitals/${category.slug}/${city.slug}`;
            }
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          // Do Nothing
        }
      }

      result.label = `Top 10 Category ${_.capitalize(
        facilityType
      )}s in ${_.capitalize(locationType)}`;

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getStateCityLinks(
    pageType: string,
    category: GetCategoryEntity,
    cityStateCountryId: number
  ) {
    try {
      const result = {
        label: "Filter by geography",
        links: {},
      };

      let key: string = `${REDIS_KEYS.STATE_CITY_LINKS}`;

      if (category?.id) {
        key += `:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`;
      }
      key += `:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${cityStateCountryId}`;

      const cacheResults = await redisClient.get(key);

      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.getStateCityLinks.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.getStateCityLinks.name);

        if (category?.id) {
          let facilityType: string = FACILITY_TYPE.HOSPITAL;

          const serviceIds = await this.categoryRepo.getServiceIdsByCategoryId(
            category.id
          );
          const specializationIds =
            await this.categoryRepo.getSpecializationIdsByCategoryId(
              category.id
            );

          if (
            [
              FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            let states: {
              id: number;
              name: string;
              slug: string;
            }[] = [];

            result.label = "Hospitals by State";

            if (
              [
                FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
                FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
              ].includes(pageType)
            ) {
              facilityType = FACILITY_TYPE.CLINIC;
            }

            if (serviceIds.length > 0) {
              const serStates = await this.serviceRepo.getStatesByServiceIds(
                serviceIds,
                _.capitalize(facilityType)
              );
              states.push(...serStates);
            } else if (specializationIds.length > 0) {
              const specStates =
                await this.specializationRepo.getStatesBySpecilizationIds(
                  specializationIds,
                  _.capitalize(facilityType)
                );
              states.push(...specStates);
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

              states.push(...allStates);
            }

            states.forEach((state) => {
              result.links[state.name] = category?.slug
                ? `/${facilityType.toLowerCase()}s/${category.slug}/${
                    state.slug
                  }`
                : `/${facilityType.toLowerCase()}s/${state.slug}`;
            });

            if (
              pageType ===
                FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf() ||
              pageType === FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf()
            ) {
              result.label = "Hospitals by cities";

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
                .andWhere("city.state_id = :stateId", {
                  stateId: cityStateCountryId,
                })
                .getRawMany();

              cities.forEach((city) => {
                if (facilityType === FACILITY_TYPE.HOSPITAL) {
                  result.links[city.name] = `/${facilityType.toLowerCase()}s/${
                    city.slug
                  }`;
                }
              });

              if (
                pageType ===
                  FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf() ||
                pageType ===
                  FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf()
              ) {
                let cities: {
                  name: string;
                  slug: string;
                }[] = [];

                result.label = `${category?.name} Hospitals by cities`;

                if (
                  facilityType ===
                  FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf()
                )
                  facilityType = FACILITY_TYPE.CLINIC;

                if (serviceIds.length > 0) {
                  const servCities = await getQueryManager()
                    .createQueryBuilder(City, "city")
                    .select(["city.name AS name", "slug.slug AS slug"])
                    .innerJoin(
                      Facility,
                      "facility",
                      "facility.city_id = city.id"
                    )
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
                      stateId: cityStateCountryId,
                    })

                    .limit(100)
                    .getRawMany();

                  cities.push(...servCities);
                }
                if (specializationIds.length > 0) {
                  const specCities = await getQueryManager()
                    .createQueryBuilder(City, "city")
                    .select(["city.name AS name", "slug.slug AS slug"])
                    .innerJoin(
                      Facility,
                      "facility",
                      "facility.city_id = city.id"
                    )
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
                      stateId: cityStateCountryId,
                    })

                    .limit(100)
                    .getRawMany();

                  cities.push(...specCities);
                }

                cities.forEach((city) => {
                  if (facilityType === FACILITY_TYPE.HOSPITAL) {
                    result.links[
                      city.name
                    ] = `/${facilityType.toLowerCase()}s/${category?.slug}/${
                      city.slug
                    }`;
                  }
                });

                if (
                  pageType ===
                    FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf() ||
                  pageType ===
                    FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf()
                ) {
                  result.label = "Hospitals by cities";

                  const stateId = await getQueryManager()
                    .createQueryBuilder(City, "city")
                    .select(["city.state_id AS state_id"])
                    .where("city.id = :cityId", { cityId: cityStateCountryId })
                    .getRawOne();

                  const cities = await getQueryManager()
                    .createQueryBuilder(City, "city")
                    .select(["city.name AS name", "slug.slug AS slug"])
                    .innerJoin(
                      Facility,
                      "facility",
                      "facility.city_id = city.id"
                    )
                    .leftJoin(
                      Slug,
                      "slug",
                      "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
                    )
                    .where("facility.type = :facilityType", { facilityType })
                    .andWhere("facility.status_id = 1")
                    .andWhere("city.state_id = :stateId", {
                      stateId: stateId?.state_id,
                    })
                    .getRawMany();

                  cities.forEach((city) => {
                    if (facilityType === FACILITY_TYPE.HOSPITAL) {
                      result.links[
                        city.name
                      ] = `/${facilityType.toLowerCase()}s/${city.slug}`;
                    }
                  });

                  if (
                    pageType ===
                      FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf() ||
                    pageType ===
                      FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf()
                  ) {
                    let cities: {
                      name: string;
                      slug: string;
                    }[] = [];

                    result.label = `${category?.name} Hospitals by cities`;
                    const stateId = await getQueryManager()
                      .createQueryBuilder(City, "city")
                      .select(["city.state_id AS state_id"])
                      .where("city.id = :cityId", {
                        cityId: cityStateCountryId,
                      })
                      .getRawOne();

                    if (
                      pageType ===
                      FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf()
                    )
                      facilityType = FACILITY_TYPE.CLINIC;

                    if (serviceIds.length > 0) {
                      const servCities = await getQueryManager()
                        .createQueryBuilder(City, "city")
                        .select(["city.name AS name", "slug.slug AS slug"])
                        .innerJoin(
                          Facility,
                          "facility",
                          "facility.city_id = city.id"
                        )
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

                        .where("facility.type = :facilityType", {
                          facilityType,
                        })
                        .andWhere("facility.status_id = 1")
                        .andWhere("facility.country_id = 101")
                        .andWhere("city.state_id = :stateId", {
                          stateId: stateId?.state_id,
                        })
                        .limit(100)
                        .getRawMany();
                      cities.push(...servCities);
                    }

                    if (specializationIds.length > 0) {
                      const specCities = await getQueryManager()
                        .createQueryBuilder(City, "city")
                        .select(["city.name AS name", "slug.slug AS slug"])
                        .innerJoin(
                          Facility,
                          "facility",
                          "facility.city_id = city.id"
                        )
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
                        .where("facility.type = :facilityType", {
                          facilityType,
                        })
                        .andWhere("facility.status_id = 1")
                        .andWhere("facility.country_id = 101")
                        .andWhere("city.state_id = :stateId", {
                          stateId: stateId?.state_id,
                        })
                        .limit(100)
                        .getRawMany();

                      cities.push(...specCities);
                    }

                    cities.forEach((city) => {
                      result.links[
                        city.name
                      ] = `/${facilityType.toLowerCase()}s/${category?.slug}/${
                        city.slug
                      }`;

                      cities.forEach((city) => {
                        result.links[
                          city.name
                        ] = `/${facilityType.toLowerCase()}s/${
                          category?.slug
                        }/${city.slug}`;
                      });
                    });
                  }
                }

                await redisClient.set(key, JSON.stringify(result), {
                  EX: EXPIRY.SEVEN_DAYS,
                });
              }
            }
          }
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  getCustomLinks(customPage: Page) {
    try {
      const arr = {
        label: customPage?.meta_data?.side_links?.label || "Relevant Links",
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

  async getSpecializationLinksByLocation(
    cityStateCountryId: number,
    pageType: string
  ) {
    try {
      enum location {
        COUNTRY = "COUNTRY",
        CITY = "CITY",
      }
      let locationType: location = location.COUNTRY;

      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      //TODO
      // if (category?.id) {
      //   const cacheResults = await redisClient.get(
      //     `${REDIS_KEYS.CHILD_CATEGORY_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${cityStateCountryId}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
      //   );
      //   if (cacheResults) {
      //     logCacheHit(ENTITY.FACILITY, this.getChildCategoryLocationLinks.name);

      //     return JSON.parse(cacheResults);
      //   } else {
      //     logCacheMiss(
      //       ENTITY.FACILITY,
      //       this.getChildCategoryLocationLinks.name
      //     );

      cityStateCountryId = cityStateCountryId || COUNTRY_ID.INDIA;

      const parentCategories = await this.categoryRepo.getParentCategories();

      let index = 0;
      let specializations: GetSpecEntity[] = [];

      while (true) {
        const docSpecs =
          await this.categoryRepo.getSpecializationsHavingDoctorsByCategoryId(
            parentCategories?.[index]?.id
          );

        if (docSpecs?.length > 0) {
          specializations.push(...docSpecs);
        }

        if (specializations.length >= 10) break;
      }

      if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        locationType = location.CITY;

        const city = await this.locationRepo.getCityById(cityStateCountryId);

        if (city) {
          specializations.forEach((specialization) => {
            result.links[
              `${specialization?.name} in ${city.name}`
            ] = `/${specialization?.slug}/${city.slug}`;
          });
        }
      } else if (
        [
          FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        locationType = location.COUNTRY;

        const country = await this.countryRepo.getCountryById(
          cityStateCountryId
        );

        if (country?.id) {
          specializations.forEach((specialization) => {
            result.links[
              `${specialization?.name} in ${country.name}`
            ] = `/${specialization?.slug}/${country.slug}`;
          });
        }
      } else if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        const country = await this.stateRepo.getCountryByStateId(
          cityStateCountryId
        );

        if (country?.id) {
          specializations.forEach((specialization) => {
            result.links[
              `${specialization?.name} in ${country.name}`
            ] = `/${specialization?.slug}/${country.slug}`;
          });
        }
      }

      //   await redisClient.set(
      //     `${REDIS_KEYS.CHILD_CATEGORY_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${cityStateCountryId}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
      //     JSON.stringify(result),
      //     {
      //       EX: EXPIRY.SEVEN_DAYS,
      //     }
      //   );
      // }
      // }

      result.label = `Top ${
        Object.keys(result.links).length
      } Specialization Doctors in ${_.capitalize(locationType)}`;

      return result;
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
    category: GetCategoryEntity,
    cityStateCountryId: number,
    pageType: string,
    area: GetAreaEntity
  ) {
    try {
      if (!cityStateCountryId) cityStateCountryId = COUNTRY_ID.INDIA;

      const result = {
        label: `Cost of Treatment`,
        links: {},
      };

      let key: string = `${REDIS_KEYS.RELATED_COST_PAGES}`;

      if (category?.id) {
        key += `:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`;
      }
      if (area?.id) {
        key += `:${ASSISTED_KEYS.AREA_ID}#${area.id}`;
      }

      key += `:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${cityStateCountryId}`;

      const cacheResults = await redisClient.get(key);

      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.relatedCostPages.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.relatedCostPages.name);

        let costPages: { url: string; avg: number }[];

        let cityStateCountryOrArea = await this.getLocationById(
          pageType,
          cityStateCountryId,
          area
        );

        if (cityStateCountryOrArea?.name)
          result.label = `Cost of Treatment in ${_.capitalize(
            cityStateCountryOrArea?.name
          )}`;

        if (category) {
          if (
            [
              FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            costPages =
              await this.costRepo.getCostPageByLocationIdAndCategoryId(
                category.id,
                {
                  countryId: cityStateCountryId,
                }
              );
          } else {
            costPages =
              await this.costRepo.getCostPageByLocationIdAndCategoryId(
                category.id,
                {
                  cityId: cityStateCountryId,
                }
              );
          }

          if (costPages.length > 0) {
            costPages.forEach((costPage) => {
              result.links[`${category.name} - ${costPage.avg}`] = costPage.url;
            });
          }
        }

        await redisClient.set(key, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  title(
    customPage: Page,
    category: GetCategoryEntity,
    cityStateCountry: { id: number; name: string; slug: string } | null,
    pageType: string
  ) {
    try {
      if (customPage?.title) {
        return customPage?.title;
      }

      let title = "";
      let facilityType: string = FACILITY_TYPE.HOSPITAL.valueOf();

      if (
        customPage?.meta_data?.top_content &&
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = FACILITY_TYPE.CLINIC.valueOf();
        title = `How much does ${category?.name} cost in ${cityStateCountry?.name}`;
      } else {
        facilityType = FACILITY_TYPE.HOSPITAL.valueOf();

        title = "10 Best ";
        title += category?.name ? `${category.name} ` : "";
        title +=
          facilityType === "Both "
            ? `${FACILITY_TYPE.HOSPITAL.valueOf()}s `
            : `${facilityType}s `;
        title += cityStateCountry?.name ? `in ${cityStateCountry.name} ` : "";
      }

      title += `- Updated ${new Date().getFullYear()} | ClinicSpots`;

      return title;
    } catch (error: any) {
      throw error;
    }
  }

  // async getRelevantLinks(
  //   category: {
  //     id: number;
  //     name: string;
  //     slug: string;
  //   } | null,
  //   pageType: string,
  //   slugs: { id: number; name: string; slug: string } | null
  // ) {
  //   try {
  //     const result: {
  //       label: string;
  //       links: LooseObject;
  //     } = {
  //       label: "Filter by Treatments & Procedures",
  //       links: {},
  //     };

  //     if (
  //       pageType ==
  //       FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf()
  //     ) {
  //       const childCategories: { name: string; slug: number }[] =
  //         await this.categoryRepo.getChildCategories(categoryObj?.id);

  //       if (childCategories) {
  //         childCategories.forEach((child) => {
  //           arr.links[child.name] = `/hospitals/${child.slug}`;
  //         });
  //       }
  //     } else if (
  //       pageType ===
  //       FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf()
  //     ) {
  //       const childCategories: { name: string; slug: number }[] =
  //         await this.categoryRepo.getChildCategories(categoryObj?.id);

  //       const parentCategory: { name: string; slug: number } =
  //         await this.categoryRepo.getParentCategoryId(categoryObj?.id);
  //       if (childCategories) {
  //         childCategories.forEach((child) => {
  //           arr.links[child.name] = slugs?.slug
  //             ? `/hospitals/${child.slug}/${slugs.slug}`
  //             : `/hospitals/${child.slug}`;
  //         });
  //       } else {
  //         if (parentCategory) {
  //           arr.links[parentCategory.name] = slugs?.slug
  //             ? `/hospitals/${parentCategory.slug}/${slugs.slug}`
  //             : slugs?.slug;
  //         }
  //       }
  //     } else if (
  //       pageType ===
  //       FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf()
  //     ) {
  //       const childCategories: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       }[] = await this.categoryRepo.getChildCategories(categoryObj?.id);

  //       const parentCategory: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       } = await this.categoryRepo.getParentCategoryId(categoryObj?.id);
  //       if (childCategories) {
  //         childCategories.forEach((child) => {
  //           if (
  //             child.facility_listing_type === "Both" ||
  //             child.facility_listing_type === facilityTypes.HOSPITAL
  //           )
  //             arr.links[child.name] = slugs?.slug
  //               ? `/hospitals/${child.slug}/${slugs.slug}`
  //               : `/hospitals/${child.slug}`;
  //           else
  //             arr.links[child.name] = slugs?.slug
  //               ? `/clinics/${child.slug}/${slugs.slug}`
  //               : `/clinics/${child.slug}`;
  //         });
  //       } else {
  //         if (parentCategory) {
  //           if (
  //             parentCategory.facility_listing_type === "Both" ||
  //             parentCategory.facility_listing_type === facilityTypes.HOSPITAL
  //           )
  //             arr.links[parentCategory.name] = slugs?.slug
  //               ? `/hospitals/${parentCategory.slug}/${slugs?.slug}`
  //               : `/hospitals/${parentCategory.slug}`;
  //           else
  //             arr.links[parentCategory.name] = slugs?.slug
  //               ? `/clinics/${parentCategory.slug}/${slugs.slug}`
  //               : `/clinics/${parentCategory.slug}`;
  //         }
  //       }
  //     } else if (pageType === FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf()) {
  //       const hubCategories: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       }[] = await this.categoryRepo.getParentCategories();

  //       if (hubCategories) {
  //         hubCategories.forEach((child) => {
  //           if (
  //             child.facility_listing_type === "Both" ||
  //             child.facility_listing_type === facilityTypes.HOSPITAL
  //           )
  //             arr.links[child.name] = slugs?.slug
  //               ? `/hospitals/${child.slug}/${slugs?.slug}`
  //               : `/hospitals/${child.slug}`;
  //           else
  //             arr.links[child.name] = slugs?.slug
  //               ? `/clinics/${child.slug}/${slugs?.slug}`
  //               : `/clinics/${child.slug}`;
  //         });
  //       }
  //     } else if (pageType === FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf()) {
  //       const hubCategories: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       }[] = await this.categoryRepo.getParentCategories();

  //       if (hubCategories) {
  //         hubCategories.forEach((child) => {
  //           if (
  //             child.facility_listing_type === "Both" ||
  //             child.facility_listing_type === facilityTypes.CLINIC
  //           )
  //             arr.links[child.name] = slugs?.slug
  //               ? `/clinics/${child.slug}/${slugs?.slug}`
  //               : `/clinics/${child.slug}`;
  //           else
  //             arr.links[child.name] = slugs?.slug
  //               ? `/hospitals/${child.slug}/${slugs?.slug}`
  //               : `/hospitals/${child.slug}`;
  //         });
  //       }
  //     } else if (
  //       pageType === FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf() ||
  //       pageType === FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf()
  //     ) {
  //       {
  //         const hubCategories: {
  //           name: string;
  //           slug: number;
  //           facility_listing_type: string;
  //         }[] = await this.categoryRepo.getParentCategories();

  //         if (hubCategories) {
  //           hubCategories.forEach((child) => {
  //             if (
  //               child.facility_listing_type === "Both" ||
  //               child.facility_listing_type === facilityTypes.HOSPITAL
  //             )
  //               arr.links[child.name] = slugs?.slug
  //                 ? `/hospitals/${child.slug}/${slugs?.slug}`
  //                 : `/hospitals/${child.slug}`;
  //             else
  //               arr.links[child.name] = slugs?.slug
  //                 ? `/clinics/${child.slug}/${slugs?.slug}`
  //                 : `/clinics/${child.slug}`;
  //           });
  //         }
  //       }
  //     } else if (
  //       pageType === FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf()
  //     ) {
  //       {
  //         const cityObj: {
  //           id: number;
  //           name: string;
  //           slug: string;
  //         } | null = await this.cityRepo.getCityByAreaId(slugs?.sluggable_id);
  //         const hubCategories: {
  //           name: string;
  //           slug: number;
  //           facility_listing_type: string;
  //         }[] = await this.categoryRepo.getParentCategories();

  //         if (hubCategories) {
  //           hubCategories.forEach((child) => {
  //             if (
  //               child.facility_listing_type === "Both" ||
  //               child.facility_listing_type === facilityTypes.HOSPITAL
  //             )
  //               arr.links[
  //                 child.name
  //               ] = `/hospitals/${child.slug}/${cityObj?.name}`;
  //             else arr.links[child.name] = `/clinics/${child.slug}`;
  //           });
  //         }
  //       }
  //     } else if (
  //       pageType ===
  //       FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf()
  //     ) {
  //       const childCategories: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       }[] = await this.categoryRepo.getChildCategories(categoryObj?.id);

  //       const parentCategory: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       } = await this.categoryRepo.getParentCategoryId(categoryObj?.id);
  //       if (childCategories) {
  //         childCategories.forEach((child) => {
  //           if (
  //             child.facility_listing_type === "Both" ||
  //             child.facility_listing_type === facilityTypes.HOSPITAL
  //           )
  //             arr.links[child.name] = slugs?.slug
  //               ? `/hospitals/${child.slug}/${slugs?.slug}`
  //               : `/hospitals/${child.slug}`;
  //           else
  //             arr.links[child.name] = slugs?.slug
  //               ? `/clinics/${child.slug}/${slugs?.slug}`
  //               : `/clinics/${child.slug}`;
  //         });
  //       } else {
  //         if (parentCategory) {
  //           if (
  //             parentCategory.facility_listing_type === "Both" ||
  //             parentCategory.facility_listing_type === facilityTypes.HOSPITAL
  //           )
  //             arr.links[parentCategory.name] = slugs?.slug
  //               ? `/hospitals/${parentCategory.slug}/${slugs?.slug}`
  //               : `/hospitals/${parentCategory.slug}`;
  //           else
  //             arr.links[parentCategory.name] = slugs?.slug
  //               ? `/clinics/${parentCategory.slug}`
  //               : `/clinics/${parentCategory.slug}`;
  //         }
  //       }
  //     } else if (
  //       pageType === FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf()
  //     ) {
  //       const hubCategories: {
  //         name: string;
  //         slug: number;
  //         facility_listing_type: string;
  //       }[] = await this.categoryRepo.getParentCategories();

  //       if (hubCategories) {
  //         hubCategories.forEach((child) => {
  //           if (
  //             child.facility_listing_type === "Both" ||
  //             child.facility_listing_type === facilityTypes.HOSPITAL
  //           )
  //             arr.links[child.name] = `/hospitals/${child.slug}`;
  //           else arr.links[child.name] = `/clinics/${child.slug}`;
  //         });
  //       }
  //     }
  //     arr.links = Object.fromEntries(Object.entries(arr.links).slice(0, 8));
  //     return arr;
  //   } catch (error) {
  //     throw error;
  //   }
  // }

  // TODO (Clean up)
  description(
    customPage: Page,
    category: GetCategoryEntity,
    cityStateCountry: { id: number; name: string; slug: string } | null,
    facilities: { data: { type: string | undefined }[] }
  ) {
    try {
      if (customPage?.description) {
        return customPage.description;
      }

      const type = _.capitalize(facilities?.data[0]?.type);

      let description = "Well researched list of best ";
      description += category?.name ? `${category.name} ` : "";
      description += type ? `${type} ` : "hospitals ";
      description +=
        (cityStateCountry?.name ? `in ${cityStateCountry.name}` : "") +
        ", updated in " +
        new Date().getFullYear() +
        ". Get detailed information about each ";
      description +=
        (type ? type.toLowerCase() : FACILITY_TYPE.HOSPITAL) +
        " & the visiting doctors, book appointments, contact ";
      description +=
        (type ? type.toLowerCase() : FACILITY_TYPE.HOSPITAL) +
        " & plan your visit.";

      return description;
    } catch (error) {
      throw error;
    }
  }

  pageHeading(
    customPage: Page,
    category: GetCategoryEntity,
    cityStateCountry: { id: number; name: string; slug: string } | null,
    pageType: string
  ) {
    try {
      if (customPage?.meta_data["page_heading"]) {
        return customPage.meta_data["page_heading"];
      }

      let facilityType = FACILITY_TYPE.HOSPITAL.valueOf();

      if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = FACILITY_TYPE.CLINIC.valueOf();
      }

      return `Best ${category?.name ? category.name : ""} ${facilityType}s ${
        cityStateCountry?.name ? `in ${cityStateCountry.name}` : ""
      }`;
    } catch (error) {
      throw error;
    }
  }

  async getLocationBasedLinks(cityStateCountryId: number, pageType: string) {
    try {
      const result = {
        label: "Top Searched Cities",
        links: {},
      };

      if (_.toLower(pageType).indexOf(_.toLower(FACILITY_TYPE.CLINIC)) >= 0) {
        let topCities;

        if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
          ].includes(pageType)
        ) {
          topCities =
            await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
              cityStateCountryId || COUNTRY_ID.INDIA
            );
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          const country = await this.cityRepo.getCountryByCityId(
            cityStateCountryId
          );

          topCities =
            await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
              country?.id
            );
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          const country = await this.stateRepo.getCountryByStateId(
            cityStateCountryId
          );

          topCities =
            await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
              country?.id
            );
        }

        if (topCities.length > 0) {
          for (let i = 0; i < topCities.length; i++) {
            const city = topCities[i];
            result.links[`Clinics in ${city.name}`] = `/clinics/${city.slug}`;
          }
        }
      } else if (
        _.toLower(pageType).indexOf(_.toLower(FACILITY_TYPE.HOSPITAL)) >= 0
      ) {
        let topCities;

        if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
          ].includes(pageType)
        ) {
          topCities =
            await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
              cityStateCountryId || COUNTRY_ID.INDIA
            );
        } else if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          const country = await this.cityRepo.getCountryByCityId(
            cityStateCountryId
          );

          topCities =
            await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
              country?.id
            );
        } else if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          const country = await this.stateRepo.getCountryByStateId(
            cityStateCountryId
          );

          topCities =
            await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
              country?.id
            );
        }

        if (topCities.length > 0) {
          for (let i = 0; i < topCities.length; i++) {
            const city = topCities[i];
            result.links[
              `Hospitals in ${city.name}`
            ] = `/hospitals/${city.slug}`;
          }
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getLocationById(
    pageType: string,
    cityStateCountry: number,
    area: GetAreaEntity
  ) {
    try {
      if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
        ].includes(pageType)
      )
        return this.countryRepo.getCountryById(cityStateCountry);

      if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
        ].includes(pageType)
      )
        return this.stateRepo.getStateById(cityStateCountry);

      if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
        ].includes(pageType)
      )
        return this.cityRepo.getCityById(cityStateCountry);

      if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
        ].includes(pageType)
      )
        return this.areaRepo.getAreaById(area?.id);

      return null;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedFaq(
    pageType: string,
    category: GetCategoryEntity
  ): Promise<{ label: string; data: LooseObject }> {
    try {
      let result: { label: string; data: LooseObject } = {
        label: "Frequently Asked Questions",
        data: {},
      };

      let faqs;

      if (category?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getRelatedFaq.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getRelatedFaq.name);

          if (
            [
              FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
              FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            ].includes(pageType)
          ) {
            faqs = await this.categoryRepo.getFaqsByCategoryId(category.id);
          }
          if (faqs.length > 0) result.data = faqs;

          await redisClient.set(
            `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  // async leadFormSource(
  //   listingType: string,
  //   categoryObj: {
  //     name: string;
  //     facility_listing_type: string;
  //     id: number;
  //   },
  //   CityStateCountryObj: {
  //     slug: string;
  //   }
  // ) {
  //   try {
  //     const cacheResults = await redisClient.get(
  //       `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryObj?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${listingType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}:${CityStateCountryObj}`
  //     );
  //     if (cacheResults) {
  //       logCacheHit(ENTITY.FACILITY, this.leadFormSource.name);
  //       return JSON.parse(cacheResults);
  //     } else {
  //       logCacheMiss(ENTITY.FACILITY, this.leadFormSource.name);
  //       let category = "";
  //       let type = "";
  //       let location = "";
  //       if (
  //         [
  //           FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),

  //           FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
  //         ].includes(listingType)
  //       ) {
  //         category = categoryObj.name;
  //         const categoryType: any = categoryObj.facility_listing_type;
  //         type = [facilityTypes.HOSPITAL, facilityTypes.CLINIC].includes(
  //           categoryType
  //         )
  //           ? categoryType
  //           : "Center";
  //         location = CityStateCountryObj
  //           ? _.capitalize(CityStateCountryObj.slug)
  //           : "India";
  //       } else if (
  //         [
  //           FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
  //         ].includes(listingType)
  //       ) {
  //         type =
  //           listingType.indexOf(facilityTypes.CLINIC) === -1
  //             ? facilityTypes.HOSPITAL
  //             : facilityTypes.CLINIC;
  //         location = CityStateCountryObj
  //           ? _.capitalize(CityStateCountryObj.slug)
  //           : "India";
  //       } else if (
  //         [
  //           FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
  //         ].includes(listingType)
  //       ) {
  //         type =
  //           listingType.indexOf(facilityTypes.CLINIC) === -1
  //             ? facilityTypes.HOSPITAL
  //             : facilityTypes.CLINIC;
  //         category = categoryObj.name;
  //         location = CityStateCountryObj
  //           ? _.capitalize(CityStateCountryObj.slug)
  //           : "India";
  //       } else if (
  //         [
  //           FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
  //           FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
  //         ].includes(listingType)
  //       ) {
  //         type =
  //           listingType.indexOf(facilityTypes.CLINIC) === -1
  //             ? facilityTypes.HOSPITAL
  //             : facilityTypes.CLINIC;
  //         location =
  //           listingType.indexOf(_.toLower(ENTITY.AREA)) !== -1
  //             ? _.capitalize(CityStateCountryObj.slug) + ", "
  //             : "" + _.capitalize(CityStateCountryObj.slug);
  //       } else if (
  //         listingType === FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf()
  //       ) {
  //         type = facilityTypes.HOSPITAL;
  //         location = "India";
  //       } else if (listingType === FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf()) {
  //         type = facilityTypes.CLINIC;
  //         location = "India";
  //       } else if (
  //         listingType === FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf()
  //       ) {
  //         type = facilityTypes.HOSPITAL;
  //         location = _.capitalize(CityStateCountryObj.slug);
  //       }
  //       let metaData = {
  //         category,
  //         type,
  //         location,
  //       };
  //       const result: {
  //         source: string;
  //         service: null | string;
  //         specialization: {
  //           id: number | null;
  //           name: string | null;
  //         };
  //       } = await this.getLeadFormSource(metaData, listingType, categoryObj);
  //       await redisClient.set(
  //         `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryObj?.id}:${ASSISTED_KEYS.PAGE_TYPE}:${listingType}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}:${CityStateCountryObj}`,
  //         JSON.stringify(result),
  //         {
  //           EX: EXPIRY.FOURTEEN_DAYS,
  //         }
  //       );
  //       return result;
  //     }
  //   } catch (error) {
  //     throw error;
  //   }
  // }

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
          await this.categoryRepo.getSpecializationIdsByCategoryId(
            category?.id
          );
        const OwnerIds = await getQueryManager()
          .createQueryBuilder(Specialization, "sp")
          .select(["sp.id AS id,sp.adjective AS adjective"])
          .where("id=:spec_id", { spec_id: specializationIds?.[0] })
          .getRawMany();
        const specializationOwnersIds = OwnerIds.map((obj) => {
          return { id: obj.id, name: obj.adjective };
        });
        if (
          [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),

            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(listingType)
        ) {
          if (specializationIds && specializationIds.length >= 1) {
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
      return {
        order: customPage?.meta_data?.lead_forms || [],
        data: await this.leadRepository.getLeadTemplates(
          customPage?.meta_data?.lead_forms || []
        ),
      };
    } catch (err) {
      throw err;
    }
  }

  getBreadcrumbsOfListing(
    pageType: string,
    category: GetCategoryEntity,
    cityStateCountry: { id: number; name: string; slug: string } | null
  ) {
    try {
      let breadcrumbs: {
        [key: string]: string;
      } = { Home: "/" };

      if (pageType === FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf()) {
        breadcrumbs["Hospitals"] = "/hospitals";
      } else if (pageType === FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf()) {
        breadcrumbs["Clinics"] = "/clinics";
      } else if (
        [FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf()].includes(
          pageType
        ) &&
        cityStateCountry?.slug
      ) {
        breadcrumbs[
          _.capitalize(cityStateCountry.name)
        ] = `/hospitals/${cityStateCountry.slug}`;
      } else if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
        ].includes(pageType) &&
        cityStateCountry?.slug
      ) {
        breadcrumbs[
          `Hospitals in ${cityStateCountry.name}`
        ] = `/hospitals/${cityStateCountry.slug}`;

        if (category?.name) {
          breadcrumbs[
            _.capitalize(category.name)
          ] = `/hospitals/${category.name}/${cityStateCountry.slug}`;
        }
      } else if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
        ].includes(pageType) &&
        cityStateCountry?.name
      ) {
        breadcrumbs["Hospitals"] = "/hospitals";

        breadcrumbs[
          `Hospitals in ${cityStateCountry.name}`
        ] = `/hospitals/${cityStateCountry.slug}`;
      } else if (
        [
          FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
        ].includes(pageType) &&
        cityStateCountry?.slug
      ) {
        breadcrumbs["Clinics"] = "/clinics";

        breadcrumbs[
          `Clinics in ${cityStateCountry.name}`
        ] = `/clinics/${cityStateCountry.slug}`;
      } else if (
        pageType ===
        FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf()
      ) {
        breadcrumbs["Hospitals"] = "/hospitals";

        if (category?.name) {
          breadcrumbs[
            _.capitalize(category.name)
          ] = `/hospitals/${category.slug}`;
        }
      } else if (
        pageType ===
        FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf()
      ) {
        breadcrumbs["Clinics"] = "/clinics";

        if (category?.name) {
          breadcrumbs[category.name] = `/clinics/${category.slug}/india`;
        }
      } else if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        breadcrumbs["Hospitals"] = "/hospitals";

        if (category?.name) {
          breadcrumbs[category.name] = `/hospitals/${category.slug}`;
          breadcrumbs[
            _.capitalize(cityStateCountry?.name)
          ] = `/hospitals/${category.slug}/${cityStateCountry?.slug}`;
        }
      } else if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        breadcrumbs["Clinics"] = "/clinics";

        if (category?.id) {
          breadcrumbs[
            _.capitalize(category.name)
          ] = `/clinics/${category.slug}`;
          breadcrumbs[
            _.capitalize(cityStateCountry?.slug)
          ] = `/clinics/${category.slug}/${cityStateCountry?.slug}`;
        }
      }

      return breadcrumbs;
    } catch (err) {
      throw err;
    }
  }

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
