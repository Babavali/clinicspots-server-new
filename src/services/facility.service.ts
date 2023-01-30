import { container } from "../loaders/container";
import _, { lowerCase, toLower } from "lodash";
import { DoctorVisit } from "../entity/doctorVisit.entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import cls from "../plugins/cls";
import { Specialization } from "../entity/specialization.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
import config from "../config";
import {
  Faq,
  CategoryFaq,
  Tag,
  Slug,
  Question,
  Answer,
  QuestionCategory,
  Cost,
  Page,
  Doctor,
  Media,
  DoctorEducation,
  Facility,
  Categorizable,
  ServiceProvider,
  Category,
} from "../entity";

import DbException from "../exceptions/Db.exception";
class FacilityService {
  protected facilityRepo = container.cradle.facitlityRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected page: any;
  protected facilities: any;

  /** Profile */
  async profile(facilitySlug: string) {
    try {
      this.page = await cls.get("page");

      let facility = await this.facilityRepo.profile(facilitySlug);
      // return facility;

      facility.amenities = facility?.amenities?.filter(
        (obj: { category: string }) => {
          return obj.category;
        }
      );

      facility.patient_stories = facility?.patient_stories?.filter(
        (obj: { title: string }) => {
          return obj.title;
        }
      );

      facility.payment_methods = _.compact(
        _.uniq(
          facility.payment_methods.map((obj: { method: string }) => {
            return obj.method;
          })
        )
      );

      facility.accreditations = facility.accreditations.filter(
        (obj: { name: string }) => {
          return obj.name;
        }
      );

      // facility.achievements = facility.achievements.filter(
      //   (obj: { name: string }) => {
      //     return obj.name;
      //   }
      // );

      facility.amenities = _.mapValues(
        _.groupBy(facility?.amenities, "category"),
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

      facility.accreditations = _.uniqBy(
        facility?.accreditations,
        function (obj: { name: string; url: string; abbreviation: string }) {
          return obj.name;
        }
      ).map((accreditations) => {
        return {
          url: accreditations.url,
          abbreviation: accreditations.abbreviation,
          name: accreditations.name,
        };
      });

      facility.patientStories = _.uniqBy(
        facility?.patient_stories,
        function (obj: { title: string; url: string; description: string }) {
          return obj.title;
        }
      ).map((stories) => {
        if (stories.url || stories.title || stories.description)
          return {
            url: stories.url,
            title: stories.title,
            description: stories.description,
          };
      });

      // facility.achievements = _.uniqBy(
      //   facility?.achievements,
      //   function (obj: { name: string; year: number }) {
      //     return obj.name;
      //   }
      // ).map((achievements) => {
      //   if (achievements.name || achievements.year)
      //     return {
      //       year: achievements.year,
      //       name: achievements.name,
      //     };
      // });

      const Logo = _.uniqBy(
        facility?.media,
        function (obj: { name: string; purpose: string }) {
          return obj.name;
        }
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
        function (obj: { name: string; purpose: string }) {
          return obj.name;
        }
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

      let cityName = facility?.city_name;
      let citySlug = await this.slugRepo.getSlugOfCity(facility?.city_id);
      let areaSlug = await this.slugRepo.getSlugOfArea(facility?.area_id);
      let areaName = facility?.area?.name;

      let result = {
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
        facility_images: facility.media,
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
        // achievements: facility?.achievements,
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
        // TODO (function "getOpenStatus" logic half completed)
        // open_status: await this.getOpenStatus(facility?.meta_data),
        "24x7": facility?.meta_data?.["24x7"] ? true : false,
        // TODO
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
        amenities: facility?.amenities.length > 0 ? facility?.amenities : [],
        specializations: await this.getSpecializationsOfProfile(facility?.id),
        doctors: await this.getDoctorsOfProfile(facility?.id),
        nearby_facilities: await this.getNearbyFacilitiesOfProfile(
          facility?.area?.meta_data?.nearby_localities,
          facility?.type
        ),
        categories: await this.getDoctorCategoryLinks(
          facility?.id,
          facility?.slug
        ),
      };

      const breadcrumbs = this.getBreadcrumbsOfProfile({
        facilityType: facility?.type,
        countryName: facility?.country_name,
        cityName: facility?.city_name,
        citySlug: citySlug?.slug!,
        facilityName: facility?.name,
        facilitySlug: facility?.slug,
      });

      const title = this?.page?.title
        ? this.page?.title
        : areaName
        ? `${facility?.name} in ${areaName}, ${cityName} | ClinicSpots`
        : `${facility?.name} in ${cityName} | ClinicSpots`;

      const description = this?.page?.description
        ? this.page?.description
        : areaName
        ? `${facility?.name}, ${areaName}, ${cityName}. Find doctors in ${facility?.name}, send enquiry & get an online opinion from medical experts.`
        : `${facility?.name}, ${cityName}. Find doctors in ${facility?.name}, send enquiry & get an online opinion from medical experts.`;

      const leadFormSourceOfProfile = this.leadFormSourceOfProfile({
        facilityCity: facility?.city_name,
        facilitySlug: facility?.slug,
      });

      return {
        facility: result,
        breadcrumbs,
        title,
        description,
        canonical_url: await this.canonical_url(),
        lead_form_source: leadFormSourceOfProfile,
      };
    } catch (error) {
      // TODO
      console.log("Error =>", error);
    }
  }

  async getDoctorCategoryLinks(facilityId: number, facilitySlug: string) {
    try {
      const DocSpecCategory = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "dv")
        .select([
          "JSON_ARRAYAGG(JSON_OBJECT('id', cat.id, 'name', cat.name)) AS categories",
        ])
        .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
        .leftJoin(
          SpecializationOwner,
          "so",
          "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor'"
        )
        .leftJoin(
          Categorizable,
          "categorizable",
          "categorizable.categorizable_id = so.specialization_id AND categorizable.categorizable_type = 'Specialization'"
        )
        .innerJoin(Category, "cat", "cat.id = categorizable.category_id")
        .where("dv.facility_id = :facilityId", { facilityId })
        .groupBy("doctor.id")
        .getRawMany();

      const DocSerCategory = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "dv")
        .select([
          "JSON_ARRAYAGG(JSON_OBJECT('id', cat.id, 'name', cat.name)) AS categories",
        ])
        .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
        .leftJoin(
          ServiceProvider,
          "sp",
          "sp.service_providers_id = doctor.id AND sp.service_providers_type = 'Doctor'"
        )
        .leftJoin(
          Categorizable,
          "categorizable",
          "categorizable.categorizable_id = sp.service_id AND categorizable.categorizable_type = 'Service'"
        )
        .innerJoin(Category, "cat", "cat.id = categorizable.category_id")
        .where("dv.facility_id = :facilityId", { facilityId })
        .groupBy("doctor.id")
        .getRawMany();
      const catObjs = [...DocSerCategory, ...DocSpecCategory];
      let categories: any = [];
      catObjs.forEach((catObj) => {
        categories.push(catObj.categories);
      });
      categories = _.flatten(categories); // arrays in arrays to single array
      categories = _.uniqBy(categories, "id"); // removing duplicates number

      let catIds: number[] = categories.map((obj) => {
        return obj.id;
      });

      let slugs = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select([
          "JSON_ARRAYAGG(JSON_OBJECT('catId', sluggable_id, 'slug', slug.slug)) AS slugs",
        ])
        .where(
          "slug.sluggable_id IN (:...catIds) AND slug.sluggable_type = 'Category'",
          { catIds }
        )
        .getRawMany();

      slugs = slugs?.[0]?.slugs;
      let links = { All: `/hospital/${facilitySlug}/doctors` };
      categories.forEach((obj) => {
        const slug = slugs.find((sobj) => sobj.catId === obj.id);
        links[obj.name] = `/hospital/${facilitySlug}/doctors/${slug.slug}`;
      });
      return links;
    } catch (error) {
      console.log("error =>", error);
    }
  }
  async getNearbyFacilitiesOfProfile(
    nearbyLocalities: { id: number }[],
    type: string
  ) {
    try {
      let arr = {
        label: `Nearby ${type}s`,
        links: {},
      };
      let ids: number[] = [];
      if (nearbyLocalities) {
        ids = nearbyLocalities.map(function (locality: { id: number }) {
          return locality.id;
        });
        let nearbyFacilities = await getQueryManager()
          .createQueryBuilder(Facility, "facility")
          .select(["facility.name AS name", "slug.slug AS slug"])
          .leftJoin("facility.slug", "slug", "slug.sluggable_id = facility.id")
          .where("facility.area_id IN (:...ids)", { ids })
          .andWhere("facility.type = :type", { type })
          .andWhere("facility.status_id = 1")
          .andWhere("slug.sluggable_type = 'facility'")
          .limit(10)
          .getRawMany();

        nearbyFacilities = nearbyFacilities.map((obj) => {
          return (arr.links[obj?.name] = `/${type.toLowerCase()}/${obj.slug}`);
        });
        return arr;
      }
      return [];
    } catch (error) {
      console.log("error =>", error);
    }
  }

  async getSpecializationsOfProfile(facilityId: number) {
    try {
      let result: string[] = [];
      const specializations = await getQueryManager()
        .createQueryBuilder(SpecializationOwner, "so")
        .where(
          "so.specialization_owners_id = :facilityId and so.specialization_owners_type = 'Facility'",
          { facilityId }
        )
        .leftJoin(Specialization, "s", "s.id = so.specialization_id")
        .select(["s.name AS name"])
        .getRawMany();
      result = specializations.map((spec) => {
        return spec.name;
      });
      return result;
    } catch (error) {
      console.log("error =>", error);
    }
  }

  async getDoctorsOfProfile(facilityId: number) {
    try {
      let doctors = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "dv")
        .select([
          "doctor.id AS id",
          "doctor.first_name AS first_name",
          "doctor.last_name AS last_name",
          "doctor.website AS url",
          "doctor.gender AS gender",
          "doctor.phone AS calling_number",
          "dv.fee AS fee",
          "dv.on_call AS on_call",
          "dv.visiting_hours AS visiting_hours",
          "slug.slug AS slug",
          "media.name AS media",
          "JSON_ARRAYAGG(`spec`.`adjective`) AS specializations",
          "JSON_ARRAYAGG(docedu.course) AS educations",
        ])
        .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
        .leftJoin(
          Media,
          "media",
          "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
        )
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = doctor.id AND slug.sluggable_type ='Doctor'"
        )
        .leftJoin(DoctorEducation, "docedu", "doctor.id = docedu.doctor_id")
        .leftJoin(
          SpecializationOwner,
          "so",
          "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor'"
        )
        .innerJoin(Specialization, "spec", "spec.id = so.specialization_id")
        .where("dv.facility_id = :facilityId", { facilityId })
        .groupBy("doctor.id")
        .limit(9)
        .getRawMany();

      doctors = doctors.map((obj) => {
        return {
          specializations: _.uniq(obj.specializations).join(),
          educations: _.uniq(obj.educations).join(),
          on_call: obj.on_call === 1 ? true : false,
          visiting_hours: obj.visiting_hours.display,
          availability: this.getAvailabilityAttribute(obj.visiting_hours),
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
          full_name: `Dr. ${obj.first_name} ${obj.last_name}`.trim(),
          url: `/doctor/${obj?.slug}`,
          display_picture: obj.media
            ? {
                url: getImageUrl(obj?.media, "facility_profile_desktop"),
                alt_text: `${obj?.first_name}'s profile picture`,
              }
            : {},
        };
      });
      return doctors;
    } catch (error) {
      console.log("error =>", error);
    }
  }

  convertTime12to24 = (time12h) => {
    const [time, modifier] = time12h.split(" ");

    let [hours, minutes] = time.split(":");

    if (hours === "12") {
      hours = "00";
    }

    if (modifier === "pm") {
      hours = parseInt(hours, 10) + 12;
    }

    return `${hours}:${minutes}`;
  };

  find_available_now(times) {
    let flag = false;
    let now = new Date();
    let last_leaving_time = 0;
    let temp_array = {};
    let text = now.toLocaleTimeString();
    let currentTimeIn24hrs = this.convertTime12to24(text);
    let currentTimeInMilliSeconds =
      Number(currentTimeIn24hrs.split(":")[0]) * 60 * 60 * 1000 +
      Number(currentTimeIn24hrs.split(":")[1]) * 60 * 1000;
    times.forEach((time) => {
      let vis = this.convertTime12to24(time.visiting_time);

      let lea = this.convertTime12to24(time.leaving_time);
      let visiting_time =
        Number(vis.split(":")[0]) * 60 * 60 * 1000 +
        Number(vis.split(":")[1]) * 60 * 1000;
      let leaving_time =
        Number(lea.split(":")[0]) * 60 * 60 * 1000 +
        Number(lea.split(":")[1]) * 60 * 1000;

      if (
        visiting_time <= currentTimeInMilliSeconds &&
        currentTimeInMilliSeconds <= leaving_time
      ) {
        if (leaving_time - currentTimeInMilliSeconds > 7200000) {
          temp_array = { message: "Available Now" };
        } else {
          temp_array = {
            message: `Available till ${time.leaving_time}`,
          };
        }
        flag = true;
      }
      last_leaving_time =
        leaving_time > last_leaving_time ? leaving_time : last_leaving_time;
    });
    if (!flag) {
      if (currentTimeInMilliSeconds > last_leaving_time) {
        temp_array = {
          message: "Visits next on",
        };
      } else {
        temp_array = {
          message: "Available today",
          time: times,
        };
      }
    }

    return temp_array;
  }

  getAvailabilityAttribute(visiting_hours) {
    let result = {};
    if (visiting_hours.available) {
      let todayDate = new Date();
      /** For sorting open hours in order */
      let days: any = [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ]; // Defining the order of days in a week
      let todayDay = days[todayDate.getDay()];
      let flag = true;

      if (visiting_hours.available[todayDay]) {
        let result: any = this.find_available_now(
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
  }

  leadFormSourceOfProfile({ facilityCity, facilitySlug }) {
    let lead_form_source = {
      source: "",
      // TODO
      service: null,
      specialization: null,
    };
    lead_form_source.source = `${facilityCity}-${facilitySlug}`;

    return lead_form_source;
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
    let breadcrumbs = {
      Home: "/",
    };
    if (facilityType === "Clinic") {
      breadcrumbs["Clinic"] =
        countryName === "India"
          ? "/clinics"
          : "/clinics/" + toLower(countryName);
      cityName ? (breadcrumbs[cityName] = "/clinics/" + citySlug) : null;
      facilityName
        ? (breadcrumbs[facilityName] = "/clinic/" + facilitySlug)
        : null;
    } else {
      breadcrumbs["Hospital"] =
        countryName === "India"
          ? "/hospitals"
          : "/hospitals/" + toLower(countryName);
      cityName ? (breadcrumbs[cityName] = "/hospitals/" + citySlug) : null;
      facilityName
        ? (breadcrumbs[facilityName] = "/hospital/" + facilitySlug)
        : null;
    }
    return breadcrumbs;
  }

  /**
   * ---------------------
   *      Listing
   * ---------------------
   */

  async listing(
    { pageType, category, city_state_country, area },
    pageOptionsDto
  ) {
    this.page = await cls.get("page");

    this.facilities = await this.facilityRepo.listing(
      {
        category,
        pageType,
        city_state_country,
        area,
      },
      pageOptionsDto
    );

    const result = await Promise.all(
      this.facilities.data.map(async (facility) => {
        // console.log(facility.amenities);

        facility.amenities = facility?.amenities?.filter(
          (obj: { category: string }) => {
            return obj.category;
          }
        );

        facility.amenities = _.mapValues(
          _.groupBy(facility?.amenities, "category"),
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
          text_info: facility?.page_meta?.text_info,
          url:
            facility?.type && facility?.slug && facility?.status_id == 1
              ? `/${lowerCase(facility?.type)}/${facility?.slug}`
              : null,
          doctors_count: facility?.doctors_count,
          logo: {
            url: getImageUrl(facility?.media, "facility_profile_desktop"),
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
          amenities: facility?.amenities,
        };
      })
    );

    const relatedCostPages = await this.relatedCostPages(
      category,
      city_state_country,
      pageType
    );
    const CityStateCountrySlug = await this.getSlugOfLocationType(
      pageType,
      city_state_country
    );
    const CategorySlug = await this.slugRepo.getSlugOfCategory(
      category?.category_id
    );

    const breadcrumbs = this.getBreadcrumbsOfListing(
      pageType,
      category,
      CityStateCountrySlug,
      CategorySlug
    );

    const faqs = await this.getFaq(pageType, category);
    const leadFormSource = this.leadFormSource(
      pageType,
      category,
      CityStateCountrySlug
    );

    const leadTemplates = await this.leadTemplatesofListing();

    const bottomContent = {
      content: this.page?.meta_data?.bottom_content || null,
      button_text: this.page?.meta_data?.bottom_content_button_text || null,
    };

    const topContent = {
      content: this.page?.meta_data?.top_content || null,
      button_text: this.page?.meta_data?.top_content_button_text || null,
    };

    const pageHeading = this.pageHeading(category, CityStateCountrySlug);
    const description = this.description(category, CityStateCountrySlug);
    const Title = this.title(category, CityStateCountrySlug, pageType);
    const contentSection = this.contentSection(pageType);
    const customLinks = this.getCustomLinks();
    // const relevantLinks = this.getRelevantLinks(
    //   pageType,
    //   category,
    //   city_state_country,
    //   CityStateCountrySlug
    // );
    const relatedQuestion = await this.relatedQuestions(category, CategorySlug);

    return {
      facilities: result,
      listing_type: pageType,
      meta: this.facilities.meta,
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
      state_and_city_links: await this.getStateCityLinks(),
      related_questions: relatedQuestion,
      related_cost_pages: relatedCostPages,
      canonical_url: await this.canonical_url(),
      // relevantLinks,
      robots: this.robots(),
    };
  }

  async getStateCityLinks() {}

  // TODO: move to its own repo
  async getSpecializationOfCategory(id: number) {
    try {
      const specialization = await getQueryManager()
        .createQueryBuilder(Specialization, "specialization")
        .where("specialization.id=specializationOwner.specialization_id")
        .select(["specialization.name"])
        .leftJoin(SpecializationOwner, "specializationOwner")
        .andWhere(
          "specializationOwner.specialization_owners_id=:id AND specializationOwner.specialization_owners_type='Facility'",
          { id }
        )
        .getRawMany();
      return specialization;
    } catch (error: any) {
      throw new DbException(error?.message);
    }
  }

  getCustomLinks() {
    let arr = {
      label: this.page?.meta_data?.side_links?.label || "Relevant",
      links: {},
    };

    if (this.page?.meta_data?.side_links) {
      this.page.meta_data.side_links?.links.forEach((obj) => {
        arr.links[obj.label] = obj.link;
      });
    }
    return arr;
  }

  robots() {
    if (process.env.NODE_ENV !== "production") {
      return "nofollow, noindex";
    }
    if (this?.page?.meta_data?.robots) {
      return this.page.meta_data.robots;
    }
    if (this.facilities?.length >= 4) {
      return "follow, index";
    }
    return "nofollow, noindex";
  }

  async canonical_url() {
    const frontendHost = config.app.frontend_host;
    const frontendPath = await cls.get("X-PUBLIC-URL");

    return this?.page?.canonical_url || `${frontendHost}${frontendPath || ""}`;
  }
  //TODO (Are we still using it?)
  contentSection(pageType: string) {
    let listingType = pageType;
    let arr = {
      heading: null,
      sections: [],
    };
    if (
      [
        "hospital_category_india_listing",
        "clinic_category_india_listing",
        "hospital_category_state_listing",
        "clinic_category_state_listing",
        "hospital_category_city_listing",
        "clinic_category_city_listing",
      ].includes(listingType)
    ) {
      // arr["heading"] = 'More about ' + category?.category_name + ':';
      // arr['sections'] = $this->slugs[0]->sluggable
      // ->content_sections()
      // ->select('title', 'body')
      // ->get()
      // ->toArray();
    }

    return arr;
  }

  async relatedCostPages(category, cityStateCountry, pageType) {
    try {
      let costPage: any;

      cityStateCountry = cityStateCountry ? cityStateCountry : "India";
      if (category) {
        let cityStateCountryName = await this.getSlugOfLocationType(
          pageType,
          cityStateCountry
        );
        let capitalizedName = _.capitalize(cityStateCountryName?.slug);
        let arr = {
          label: `Cost of Treatment in ${capitalizedName}`,
          links: [],
        };
        if (pageType.indexOf("country") > -1) {
          costPage = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .where("cost.costable_id = :id", { id: category?.category_id })
            .select("cost_page_id", "avg")
            .andWhere('costable_type="Service"')
            .andWhere('location_type="Country"')
            .andWhere("location_id=:locid", { locid: cityStateCountry })
            .getRawMany();
        } else {
          costPage = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select("cost_page_id", "avg")
            .where("cost.costable_id = :id", { id: category.category_id })
            .andWhere('costable_type = "Service"')
            .andWhere('location_type = "City"')
            .andWhere("location_id = :locid", { locid: cityStateCountry })
            .getRawMany();
        }
        let page;
        if (costPage) {
          page = getQueryManager()
            .createQueryBuilder(Page, "page")
            .where("page.id=:id", { id: costPage.cost_page_id });
          arr.links[`${category.category_name} - ${costPage.avg}`] = page.url;
        }
        return arr;
      }
      return {
        label: "Cost of Treatment",
        links: [],
      };
    } catch (error: any) {
      throw new DbException(error?.message);
    }
  }

  async relatedQuestions(category, categorySlug) {
    try {
      // if(category && categorySlug)
      if (this.page?.meta_data?.show_qa_section) {
        let questionQuery = getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS body",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "slug.slug AS slug",
            "doctor.first_name AS first_name",
            "doctor.last_name AS last_name",
            "docSlug.slug AS docSlug",
            "doctor.title_name AS title_name",
            "answer.body AS answer_body",
            "answer.author_type AS answer_author_type",
            "answer.author_id AS answer_author_id",
            "docSlug.slug AS docSlug",
            "media.name as media_name",
          ])
          .addSelect(
            "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1)",
            "answers_count"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            Answer,
            "answer",
            `question.id = answer.question_id 
        AND answer.author_type = 'Doctor' 
        AND answer.status_id = 1`
          )
          .leftJoin(Doctor, "doctor", "doctor.id = answer.author_id")
          .leftJoin(
            Slug,
            "docSlug",
            "docSlug.sluggable_id = doctor.id AND docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )

          .where("question.status_id = 1")
          .orderBy("question.created_at", "DESC");
        // .limit(5);
        if (category && categorySlug) {
          questionQuery = questionQuery.innerJoin(
            QuestionCategory,
            "qc",
            "qc.category_id = :categoryId AND qc.question_id = question.id",
            { categoryId: category.category_id }
          );
        }
        let questions = await questionQuery.getRawMany();
        const length = questions.length;
        questions = questions.slice(0, 5);

        let q1: any = [];
        questions.forEach((question) => {
          let q: any = {};
          q.body = question.body;
          q.answers_count = question.answers_count;
          q.slug = question.slug;
          q.meta_text = `${question?.patient_gender} | ${question?.patient_age}`;
          q.top_answer = {
            body: question.answer_body,
            author: {
              author_type: question.answer_author_type,
              full_name: `${question?.title_name} ${question?.first_name} ${question?.last_name}`,
              display_picture: {
                url: getImageUrl(question?.media_name, "display_picture"),
                alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
              },
              slug: question.docSlug,
              url: `/doctor/${question.docSlug}`,
            },
          };
          q1.push(q);
        });
        const result = {
          label: `Questions & Answers ${
            category ? 'on "' + category?.category_name + '"' : ""
          } (${length})`,
          questions_count: length,
          hub_page_link: `/questions/${categorySlug?.slug || ""}`,
          questions: q1,
        };
        return result;
      }
      return [];
    } catch (error: any) {
      throw new DbException(error?.message);
    }
  }

  title(category, cityStateCountrySlug, pageType: string) {
    if (this.page?.title) {
      return this.page?.title;
    }

    let title = "";

    let category1 = _.capitalize(category?.category_name);
    let type = _.capitalize(this.facilities[0]?.type);
    let location = _.capitalize(cityStateCountrySlug?.slug);
    if (
      this.page?.meta_data?.top_content &&
      [
        "clinic_category_india_listing",
        "clinic_category_state_listing",
        "clinic_category_city_listing",
      ].includes(pageType)
    ) {
      title = "How much does " + category1 + " cost" + " in " + location + "?";
      title += "- Updated " + new Date().getFullYear() + " | ClinicSpots";
    } else {
      title = "10 Best ";
      title += category1 ? category1 + " " : "";
      title += type === "Both" ? "Hospitals" : `${type}s`;
      title += location ? "in " + location + " " : "";
      title += "- Updated " + new Date().getFullYear() + " | ClinicSpots";
    }
    return title;
  }

  //TODO(only this is left)
  // async getRelevantLinks(
  //   category,
  //   cityStateCountrySlug,
  //   pageType: string,
  //   slugs
  // ) {
  //   let relevantLinks = [];
  //   let arr = {
  //     label: "Filter by Treatments & Procedures",
  //     links: [],
  //   };

  //   if (pageType == "category_india_listing") {
  //     if (category) {
  //     }
  //   }
  //   //   $categoryModel = $this->slugs[0]->sluggable;
  //   //   $categoryModel->load('children.slug');

  //   //   if ($categoryModel->children->isNotEmpty()) {
  //   //     foreach ($categoryModel->children as $child) {
  //   //       // $facility_count = $this->categoryCountryFacilities($categoryModel, 'Hospital', $indiaId);
  //   //       // if ($facility_count >= 4) {
  //   //       $arr['links'][$child->name] = "/hospitals/{$child->slug->slug}";
  //   //       // }
  //   //     }
  //   //   }
  //   // } elseif ($listingType === 'category_state_listing') {
  //   //   $categoryModel = $this->slugs[0]->sluggable;
  //   //   $categoryModel->load('children.slug');

  //   //   $stateModel = $this->slugs[1]->sluggable;

  //   //   if ($categoryModel->children->isNotEmpty()) {
  //   //     foreach ($categoryModel->children as $child) {
  //   //       // $facility_count = $this->categoryStateFacilities($child, $stateModel, 'Hospital');
  //   //       // if ($facility_count >= 4) {
  //   //       $arr['links'][$child->name] = "/hospitals/{$child->slug->slug}/{$this->slugs[1]->slug}";
  //   //       // }
  //   //     }
  //   //   } else {
  //   //     $siblings = Category::with('slug')
  //   //       ->where('parent_id', $categoryModel->parent_id)
  //   //       ->where('id', '<>', $categoryModel->id)
  //   //       ->get();

  //   //     foreach ($siblings as $sibling) {
  //   //       // $facility_count = $this->categoryStateFacilities($sibling, $stateModel, 'Hospital');
  //   //       // if ($facility_count >= 4) {
  //   //       $arr['links'][$sibling->name] = "/hospitals/{$sibling->slug->slug}/{$this->slugs[1]->slug}";
  //   //       // }
  //   //     }
  //   //   }
  //   // } elseif ($listingType === 'category_city_listing') {
  //   //   $categoryModel = $this->slugs[0]->sluggable;
  //   //   $categoryModel->load('children.slug');

  //   //   $cityModel = $this->slugs[1]->sluggable;

  //   //   if ($categoryModel->children->isNotEmpty()) {
  //   //     foreach ($categoryModel->children as $child) {
  //   //       if ($child->facility_listing_type === 'Both' || $child->facility_listing_type === 'Hospital') {
  //   //         $arr['links'][$child->name] = count($this->slugs) > 1 ? "/hospitals/{$child->slug->slug}/{$this->slugs[1]->slug}" : "/hospitals/{$child->slug->slug}";
  //   //       } elseif ($child->facility_listing_type === 'Clinic') {
  //   //         $arr['links'][$child->name] = count($this->slugs) > 1 ? "/clinics/{$child->slug->slug}/{$this->slugs[1]->slug}" : "/clinics/{$child->slug->slug}";
  //   //       }
  //   //     }
  //   //   } else {
  //   //     $siblings = Category::with('slug')
  //   //       ->where('parent_id', $categoryModel->parent_id)
  //   //       ->where('id', '<>', $categoryModel->id)
  //   //       ->get();

  //   //     foreach ($siblings as $sibling) {
  //   //       if ($sibling->facility_listing_type === 'Both' || $sibling->facility_listing_type === 'Hospital') {
  //   //         $arr['links'][$sibling->name] = count($this->slugs) > 1 ? "/hospitals/{$sibling->slug->slug}/{$this->slugs[1]->slug}" : "/hospitals/{$sibling->slug->slug}";
  //   //       } elseif ($sibling->facility_listing_type === 'Clinic') {
  //   //         $arr['links'][$sibling->name] = count($this->slugs) > 1 ? "/clinics/{$sibling->slug->slug}/{$this->slugs[1]->slug}" : "/clinics/{$sibling->slug->slug}";
  //   //       }
  //   //     }
  //   //   }
  //   // } elseif ($listingType == 'hospital_india') {
  //   //   $hubCategories = Category::with('slug')
  //   //     ->whereNull('parent_id')
  //   //     ->get();

  //   //   foreach ($hubCategories as $category) {
  //   //     if ($category->facility_listing_type === 'Both' || $category->facility_listing_type === 'Hospital') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 1 ? "/hospitals/{$category->slug->slug}/{$this->slugs[1]->slug}" : "/hospitals/{$category->slug->slug}";
  //   //     } elseif ($category->facility_listing_type === 'Clinic') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 1 ? "/clinics/{$category->slug->slug}/{$this->slugs[1]->slug}" : "/clinics/{$category->slug->slug}";
  //   //     }
  //   //   }
  //   // } elseif ($listingType == 'clinic_india') {
  //   //   $hubCategories = Category::with('slug')
  //   //     ->whereNull('parent_id')
  //   //     ->get();

  //   //   foreach ($hubCategories as $category) {
  //   //     if ($category->facility_listing_type === 'Both' || $category->facility_listing_type === 'Hospital') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 1 ? "/hospitals/{$category->slug->slug}/{$this->slugs[1]->slug}" : "/hospitals/{$category->slug->slug}";
  //   //     } elseif ($category->facility_listing_type === 'Clinic') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 1 ? "/clinics/{$category->slug->slug}/{$this->slugs[1]->slug}" : "/clinics/{$category->slug->slug}";
  //   //     }
  //   //   }
  //   // } elseif (
  //   //   in_array($listingType, ['hospital_state_listing', 'hospital_city_listing', 'hospital_area_listing'])
  //   // ) {
  //   //   $hubCategories = Category::with('slug')
  //   //     ->whereNull('parent_id')
  //   //     ->get();

  //   //   foreach ($hubCategories as $category) {
  //   //     if (in_array($listingType, ['hospital_city_listing', 'hospital_area_listing'])) {
  //   //       $cityModel = $this->slugs[0]->sluggable;
  //   //       // $facility_count = $this->categoryCityFacilities($category, $cityModel, 'Hospital');
  //   //     }
  //   //     if ($listingType === 'hospital_state_listing') {
  //   //       $stateModel = $this->slugs[0]->sluggable;
  //   //       // $facility_count = $this->categoryStateFacilities($category, $stateModel, 'Hospital');
  //   //     }
  //   //     if ($category->facility_listing_type === 'Both' || $category->facility_listing_type === 'Hospital') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 0 ? "/hospitals/{$category->slug->slug}/{$this->slugs[0]->slug}" : "/hospitals/{$category->slug->slug}";
  //   //     } elseif ($category->facility_listing_type === 'Clinic') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 0 ? "/clinics/{$category->slug->slug}/{$this->slugs[0]->slug}" : "/clinics/{$category->slug->slug}";
  //   //     }
  //   //   }
  //   // } else if ($listingType == 'category_country_listing') {
  //   //   $categoryModel = $this->slugs[0]->sluggable;
  //   //   $categoryModel->load('children.slug');

  //   //   if ($categoryModel->children->isNotEmpty()) {
  //   //     foreach ($categoryModel->children as $child) {
  //   //       if ($child->facility_listing_type === 'Both' || $child->facility_listing_type === 'Hospital') {
  //   //         $arr['links'][$child->name] = count($this->slugs) > 1 ? "/hospitals/{$child->slug->slug}/{$this->slugs[1]->slug}" : "/hospitals/{$child->slug->slug}";
  //   //       } elseif ($child->facility_listing_type === 'Clinic') {
  //   //         $arr['links'][$child->name] = count($this->slugs) > 1 ? "/clinics/{$child->slug->slug}/{$this->slugs[1]->slug}" : "/clinics/{$child->slug->slug}";
  //   //       }
  //   //     }
  //   //   } else {
  //   //     $siblings = Category::with('slug')
  //   //       ->where('parent_id', $categoryModel->parent_id)
  //   //       ->where('id', '<>', $categoryModel->id)
  //   //       ->get();

  //   //     foreach ($siblings as $sibling) {
  //   //       if ($sibling->facility_listing_type === 'Both' || $sibling->facility_listing_type === 'Hospital') {
  //   //         $arr['links'][$sibling->name] = count($this->slugs) > 1 ? "/hospitals/{$sibling->slug->slug}/{$this->slugs[1]->slug}" : "/hospitals/{$sibling->slug->slug}";
  //   //       } elseif ($sibling->facility_listing_type === 'Clinic') {
  //   //         $arr['links'][$sibling->name] = count($this->slugs) > 1 ? "/clinics/{$sibling->slug->slug}/{$this->slugs[1]->slug}" : "/clinics/{$sibling->slug->slug}";
  //   //       }
  //   //     }
  //   //   }
  //   // } else if ($listingType == 'hospital_country_listing') {
  //   //   $hubCategories = Category::with('slug')
  //   //     ->whereNull('parent_id')
  //   //     ->get();
  //   //   foreach ($hubCategories as $category) {
  //   //     if ($category->facility_listing_type === 'Both' || $category->facility_listing_type === 'Hospital') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 0 ? "/hospitals/{$category->slug->slug}/{$this->slugs[0]->slug}" : "/hospitals/{$category->slug->slug}";
  //   //     } elseif ($category->facility_listing_type === 'Clinic') {
  //   //       $arr['links'][$category->name] = count($this->slugs) > 0 ? "/clinics/{$category->slug->slug}/{$this->slugs[0]->slug}" : "/clinics/{$category->slug->slug}";
  //   //     }
  //   //   }
  //   // }

  //   // $arr = new SideLinkDTO($arr);
  //   // return $arr->toArray();
  // }

  description(category, cityStateCountrySlug) {
    if (this.page?.description) {
      return this.page.description;
    }
    let category1 = _.capitalize(category?.category_name);
    let type = _.capitalize(this.facilities[0]?.type);
    let location = _.capitalize(cityStateCountrySlug?.slug);
    let description = "Well researched list of best ";
    description += category1 ? category1 + " " : "";
    description += type ? type + " " : "hospitals ";
    description +=
      (location ? "in " + location : "") +
      ", updated in " +
      new Date().getFullYear() +
      ". Get detailed information about each ";
    description +=
      (type ? type.toLowerCase() : "hospital") +
      " & the visiting doctors, book appointments, contact ";
    description +=
      (type ? type.toLowerCase() : "Hospital") + " & plan your visit.";

    return description;
  }

  pageHeading(category, cityStateCountrySlug) {
    if (this.page?.meta_data["page_heading"]) {
      return this.page?.meta_data["page_heading"];
    }

    const Category = _.capitalize(category?.category_name);
    const location = _.capitalize(cityStateCountrySlug?.slug);
    let heading = "Best ";
    heading += Category ? `${Category} ` : "";
    heading += `${this.facilities[0]?.type}s `;
    heading += location ? `in ${location}` : "";

    return heading;
  }

  // TODO
  async getLocationBasedLinks() {}

  async getSlugOfLocationType(pageType: string, cityStateCountry: number) {
    if (
      [
        "hospital_category_india_listing",
        "clinic_category_india_listing",
        "hospital_category_country_listing",
        "clinic_category_country_listing",
        "hospital_country_listing",
        "clinic_country_listing",
        "hospital_india",
        "clinic_india",
      ].includes(pageType)
    )
      return this.slugRepo.getSlugOfCountry(cityStateCountry);

    if (
      [
        "hospital_category_state_listing",
        "clinic_category_state_listing",
      ].includes(pageType)
    )
      return this.slugRepo.getSlugOfState(cityStateCountry);

    if (
      [
        "hospital_category_city_listing",
        "clinic_category_city_listing",
        "hospital_city_listing",
        "clinic_city_listing",
      ].includes(pageType)
    )
      return this.slugRepo.getSlugOfCity(cityStateCountry);

    if (["hospital_area_listing", "clinic_area_listing"].includes(pageType))
      return this.slugRepo.getSlugOfArea(cityStateCountry);
  }

  async getFaq(pageType: string, category: any) {
    const Label = "Frequently Asked Questions";
    if (category?.category_id) {
      if (
        [
          "hospital_category_india_listing",
          "clinic_category_india_listing",
          "hospital_category_state_listing",
          "clinic_category_state_listing",
          "hospital_category_city_listing",
          "clinic_category_city_listing",
          "hospital_india",
          "clinic_india",
        ].includes(pageType)
      ) {
        let faq = getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question AS question", "faq.answer AS answer"])
          .where("faq.id = catfaq.faq_id")
          .andWhere("faq.status_id = 1");
        if (
          [
            "hospital_category_india_listing",
            "clinic_category_india_listing",
            "hospital_category_state_listing",
            "clinic_category_state_listing",
          ].includes(pageType)
        ) {
          if (category?.category_id) {
            faq = faq.leftJoin(
              CategoryFaq,
              "catfaq",
              "catfaq.category_id = :categoryId",
              {
                categoryId: category.category_id,
              }
            );

            // .leftJoin(
            //   Taggable,
            //   "taggable",
            //   "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
            // )
            // .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
            // .where("tag.owner_type != 'City'");
          }
        } else if (
          [
            "hospital_category_city_listing",
            "clinic_category_city_listing",
          ].includes(pageType)
        ) {
          if (category?.category_id) {
            faq = faq.innerJoin(
              CategoryFaq,
              "catfaq",
              "catfaq.category_id = :categoryId",
              {
                categoryId: category.category_id,
              }
            );
            // .leftJoin(
            //   Taggable,
            //   "taggable",
            //   "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
            // )
            // .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
            // .where("tag.owner_type = 'City'")
            // .andWhere("tag.owner_id != :cityId", {
            //   cityId: cityStateCountry,
            // });
          }
        } else if (pageType === "hospital_india") {
          faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Hospitals In India'");
        } else if (pageType === "clinic_india") {
          faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Clinics In India'");
        }
        return { label: Label, data: await faq.limit(10).getRawMany() };
      } else return { label: Label, data: [] };
    } else return { label: Label, data: [] };
  }

  leadFormSource(
    listingType: string,
    categoryName: any,
    cityStateCountrySlug: any
  ) {
    let category = "";
    let type = "";
    let location = "";
    if (
      [
        "hospital_category_india_listing",
        "clinic_category_india_listing",
        "hospital_category_state_listing",
        "clinic_category_state_listing",
        "hospital_category_city_listing",
        "clinic_category_city_listing",
      ].includes(listingType)
    ) {
      category = categoryName.category_name;
      let categoryType = categoryName.category_facility_listing_type;
      type = ["Hospital", "Clinic"].includes(categoryType)
        ? categoryType
        : "Center";
      location = cityStateCountrySlug
        ? _.capitalize(cityStateCountrySlug.slug)
        : "India";
    } else if (
      ["hospital_country_listing", "clinic_country_listing"].includes(
        listingType
      )
    ) {
      type = listingType.indexOf("Clinic") === -1 ? "Hospital" : "Clinic";
      location = cityStateCountrySlug
        ? _.capitalize(cityStateCountrySlug.slug)
        : "India";
    } else if (
      [
        "hospital_category_country_listing",
        "clinic_category_country_listing",
      ].includes(listingType)
    ) {
      type = listingType.indexOf("Clinic") === -1 ? "Hospital" : "Clinic";
      category = categoryName.category_name;
      location = cityStateCountrySlug
        ? _.capitalize(cityStateCountrySlug.slug)
        : "India";
    } else if (
      [
        "hospital_city_listing",
        "clinic_city_listing",
        "hospital_area_listing",
        "clinic_area_listing",
      ].includes(listingType)
    ) {
      type = listingType.indexOf("Clinic") === -1 ? "Hospital" : "Clinic";
      location =
        listingType.indexOf("area") !== -1
          ? _.capitalize(cityStateCountrySlug.slug) + ", "
          : "" + _.capitalize(cityStateCountrySlug.slug);
    } else if (listingType === "hospital_india") {
      type = "Hospital";
      location = "India";
    } else if (listingType === "clinic_india") {
      type = "Clinic";
      location = "India";
    } else if (listingType === "hospital_state_listing") {
      type = "Hospital";
      location = _.capitalize(cityStateCountrySlug.slug);
    }
    let metaData = {};
    metaData["category"] = category;
    metaData["type"] = type;
    metaData["location"] = location;

    return this.getLeadFormSource(metaData, listingType, categoryName);
  }

  async getLeadFormSource(metaData, listingType: string, category) {
    try {
      let leadFormSource = {
        source: "",
        service: null,
        specialization: { id: null, name: "" },
      };

      let categoryName = _.capitalize(metaData.category);
      let type = _.capitalize(metaData.type);
      let location = _.capitalize(metaData.location);
      let lfs1 = categoryName ? categoryName + "-" : "";
      let lfs2 = type ? `${type}s-` : "hospital-or-clinic-";
      let lfs3 = location ? "in-" + location : "";
      let lfs = lfs1 + lfs2 + lfs3;

      leadFormSource.source = lfs;
      if (category) {
        let specializationIds =
          await this.categoryRepo.getCategorySpecializationIds(
            category?.category_id
          );
        const OwnerIds = await getQueryManager()
          .createQueryBuilder(Specialization, "sp")
          .select(["sp.id AS id,sp.adjective AS adjective"])
          .where("id=:spec_id", {
            spec_id: specializationIds[0],
          })
          .getRawMany();
        let specializationOwnersIds = OwnerIds.map((obj) => {
          return { id: obj.id, name: obj.adjective };
        });
        if (
          [
            "hospital_category_india_listing",
            "clinic_category_india_listing",
            "hospital_category_state_listing",
            "clinic_category_state_listing",
            "hospital_category_city_listing",
            "clinic_category_city_listing",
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
      return leadFormSource || [];
    } catch (err) {
      throw err;
    }
  }

  async leadTemplatesofListing() {
    let idsArr = this.page?.meta_data?.lead_forms || [];
    let result =
      idsArr && Object.values(idsArr).length > 0
        ? await this.leadRepository.getLeadTemplates(idsArr)
        : [];
    return {
      order: idsArr,
      data: result,
    };
  }

  getBreadcrumbsOfListing(
    pageType: string,
    category,
    cityStateCountry,
    categorySlug
  ) {
    console.log("pageType", pageType);

    let listingType = pageType;
    let breadcrumbs = {};
    breadcrumbs["Home"] = "/";
    if (listingType === "hospital_india") {
      breadcrumbs["Hospitals"] = "/hospitals";
    }
    if (listingType === "clinic_india") {
      breadcrumbs["Clinics"] = "/clinics";
    }
    let categoryName = "";
    if (category?.category_name) {
      categoryName = _.toLower(category?.category_name);
    }
    categorySlug = _.toLower(categorySlug);
    if (["hospital_country_listing"].includes(listingType)) {
      breadcrumbs[
        _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${categorySlug?.["slug"]}`;
    }
    if (
      ["hospital_category_country_listing"].includes(listingType) &&
      _.capitalize(cityStateCountry.slug) === "Turkey"
    ) {
      breadcrumbs[
        "Hospitals in " + _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${cityStateCountry.slug}`;
      if (category?.category_parent_id && category?.category_name) {
        breadcrumbs[
          _.capitalize(categoryName)
        ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
      }
      breadcrumbs[
        _.capitalize(categoryName)
      ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
    }
    if (
      [
        "hospital_state_listing",
        "hospital_city_listing",
        "hospital_area_listing",
      ].includes(listingType)
    ) {
      breadcrumbs[
        "Hospitals in " + _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${cityStateCountry.slug}`;
      if (cityStateCountry && category?.category_name) {
        breadcrumbs[
          _.capitalize(cityStateCountry.slug)
        ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
      }
    }
    if (
      [
        "clinic_state_listing",
        "clinic_city_listing",
        "clinic_area_listing",
      ].includes(listingType)
    ) {
      breadcrumbs["Clinics"] = "/clinics";
      // console.log(cityStateCountry);

      breadcrumbs[
        "Clinics in " + _.capitalize(cityStateCountry.slug)
      ] = `/clinics/${cityStateCountry.slug}`;
      if (cityStateCountry && category?.category_name) {
        breadcrumbs[
          _.capitalize(cityStateCountry.slug)
        ] = `/clinics/${categoryName}/${cityStateCountry.slug}`;
      }
    }
    if (listingType === "hospital_category_india_listing") {
      breadcrumbs["Hospitals"] = "/hospitals";
      if (category?.category_parent_id) {
        breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
      }
      breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
    }
    if (listingType === "clinic_category_india_listing") {
      let categoryModel = categoryName;
      breadcrumbs["Clinics"] = "/clinics";
      if (category?.category_parent_id) {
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
        "hospital_category_state_listing",
        "hospital_category_city_listing",
      ].includes(listingType)
    ) {
      breadcrumbs["Hospitals"] = "/hospitals";
      breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
      breadcrumbs[
        _.capitalize(cityStateCountry.slug)
      ] = `/hospitals/${categoryName}/${cityStateCountry.slug}`;
    }
    if (
      [
        "clinic_category_state_listing",
        "clinic_category_city_listing",
      ].includes(listingType)
    ) {
      breadcrumbs["Clinics"] = "/clinics";
      breadcrumbs[_.capitalize(categoryName)] = `/clinics/${categoryName}`;
      breadcrumbs[
        _.capitalize(cityStateCountry.slug)
      ] = `/clinics/${categoryName}/${cityStateCountry.slug}`;
    }
    return breadcrumbs;
  }

  // async getOpenStatus(meta_data) {
  //   let todayDate = new Date();
  //   /** For sorting open hours in order */
  //   const Weekdays = [
  //     "Sunday",
  //     "Monday",
  //     "Tuesday",
  //     "Wednesday",
  //     "Thursday",
  //     "Friday",
  //     "Saturday",
  //   ];
  //   let todayDay = Weekdays[todayDate.getDay()];
  //   let openHours = _.isEmpty(meta_data?.open_hours)
  //     ? null
  //     : meta_data?.open_hours;
  //   let _24x7 = meta_data?.["24x7"];
  //   if (!_24x7) {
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
  //   } else {
  //     return "Open 24x7";
  //   }
  // }

  getFullAddressLine(
    address_line: string,
    additional_address_line: string,
    landmark: string
  ) {
    let fullAddress = "";
    if (address_line) fullAddress = `${address_line}`;

    if (additional_address_line && fullAddress.length > 0)
      fullAddress = `${fullAddress}, ${additional_address_line}`;

    if (additional_address_line && fullAddress.length === 0)
      fullAddress = `${additional_address_line}`;

    if (landmark && fullAddress.length > 0)
      fullAddress = `${fullAddress}, ${landmark}`;

    if (landmark && fullAddress.length === 0) fullAddress = `${landmark}`;

    return fullAddress;
  }
}
export default FacilityService;
