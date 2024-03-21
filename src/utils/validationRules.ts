import { AppDataSource } from "../loaders/dataSource";
import { getQueryManager } from "../core/dataLayes/manager";
import { Area, Service, Slug, Specialization, State } from "../entity";
import { container } from "../loaders/container";
import { GetCategoryEntity } from "../types/GetEntity.type";

export function validationRulesDoctorListing() {
  const areaRepo = container.cradle.areaRepo;
  return {
    service_country: {
      sluggable_types: ["Service", "Country"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const service = await AppDataSource.createQueryBuilder()
          .select("services.has_country_page AS has_country_page")
          .from(Service, "services")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: service?.has_country_page === 1 || false,
          service: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    service_city: {
      sluggable_types: ["Service", "City"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const service = await AppDataSource.createQueryBuilder()
          .select("services.has_city_page AS has_city_page")
          .from(Service, "services")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: service?.has_city_page === 1 || false,
          service: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    service_area: {
      sluggable_types: ["Service", "City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const service = await getQueryManager()
          .createQueryBuilder(Service, "services")
          .select("services.has_area_page AS has_area_page")
          .where("services.id = :id", { id: slugs[0].sluggable_id })
          .getRawOne();

        const isAreaBelongsToCity = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .select("area.id AS id")
          .where("area.id = :areaId AND area.city_id = :cityId", {
            areaId: slugs[2].sluggable_id,
            cityId: slugs[1].sluggable_id,
          })
          .getRawOne();
        const isServiceAreaPageEnabled =
          service.has_area_page === 1 ? true : false;
        const area = await areaRepo.getAreaById(slugs[2].sluggable_id);

        return {
          isValid: isAreaBelongsToCity && isServiceAreaPageEnabled,
          service: slugs[0],
          city_state_country: slugs[1],
          area,
        };
      },
    },
    specialization_country: {
      sluggable_types: ["Specialization", "Country"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const specialization = await AppDataSource.createQueryBuilder()
          .select("specializations.has_country_page AS has_country_page")
          .from(Specialization, "specializations")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: specialization?.has_country_page === 1 || false,
          specialization: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    specialization_city: {
      sluggable_types: ["Specialization", "City"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const specialization = await AppDataSource.createQueryBuilder()
          .select("specializations.has_city_page AS has_city_page")
          .from(Specialization, "specializations")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: specialization?.has_city_page === 1 || false,
          specialization: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    specialization_area: {
      sluggable_types: ["Specialization", "City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const specialization = await getQueryManager()
          .createQueryBuilder(Specialization, "specializations")
          .select("specializations.has_area_page AS has_area_page")
          .where("specializations.id = :id", { id: slugs[0].sluggable_id })
          .getRawOne();

        const isAreaBelongsToCity = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .select("area.id AS id")
          .where("area.id = :areaId AND area.city_id = :cityId", {
            areaId: slugs[2].sluggable_id,
            cityId: slugs[1].sluggable_id,
          })
          .getRawOne();

        const isSpecializationAreaPageEnabled =
          specialization.has_area_page === 1 ? true : false;

        const area = await areaRepo.getAreaById(slugs[2].sluggable_id);
        return {
          isValid: isAreaBelongsToCity && isSpecializationAreaPageEnabled,
          specialization: slugs[0],
          city_state_country: slugs[1],
          area,
        };
      },
    },
  };
}

export function validationRulesFacilityListing() {
  const areaRepo = container.cradle.areaRepo;
  const categoryRepo = container.cradle.categoryRepo;

  return {
    hospital_india: {
      sluggable_types: [],
      callback_validation: async (
        originalUrl: string,
        _slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
        };
      },
    },
    clinic_india: {
      sluggable_types: [],
      callback_validation: async (
        originalUrl: string,
        _slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
        };
      },
    },
    hospital_category_india_listing: {
      sluggable_types: ["Category"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        if (slugs?.[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs[0]?.slug);

          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            category,
          };
        }
        return;
      },
    },
    clinic_category_india_listing: {
      sluggable_types: ["Category"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs?.[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);

          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainClinic && IsCategoryHasListingType,
            category: slugs[0],
          };
        }
        return;
      },
    },
    hospital_city_listing: {
      sluggable_types: ["City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
        };
      },
    },
    clinic_city_listing: {
      sluggable_types: ["City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
        };
      },
    },
    hospital_area_listing: {
      sluggable_types: ["City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const area = await areaRepo.getAreaBySlug(slugs?.[1]?.slug);

        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
          area,
        };
      },
    },
    clinic_area_listing: {
      sluggable_types: ["City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const area = await areaRepo.getAreaBySlug(slugs?.[1]?.slug);
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
          area,
        };
      },
    },
    hospital_state_listing: {
      sluggable_types: ["State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
        };
      },
    },
    clinic_state_listing: {
      sluggable_types: ["State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
        };
      },
    },
    hospital_country_listing: {
      sluggable_types: ["Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
        };
      },
    },
    clinic_country_listing: {
      sluggable_types: ["Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
        };
      },
    },
    hospital_category_city_listing: {
      sluggable_types: ["Category", "City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return;
      },
    },
    clinic_category_city_listing: {
      sluggable_types: ["Category", "City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;

          return {
            isValid: IsUrlContainClinic && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return;
      },
    },
    hospital_category_state_listing: {
      sluggable_types: ["Category", "State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return {
          isValid: false,
        };
      },
    },
    clinic_category_state_listing: {
      sluggable_types: ["Category", "State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return {
          isValid: false,
        };
      },
    },
    hospital_category_country_listing: {
      sluggable_types: ["Category", "Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;

        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs[0]?.slug);

          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        throw new Error("Second Element in array should be of type Category");
      },
    },
    clinic_category_country_listing: {
      sluggable_types: ["Category", "Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainClinic && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        throw new Error("Second Element in array should be of type Category");
      },
    },
  };
}

export function validationRulesCategoryListing() {
  return {
    category: {
      sluggable_types: ["Category"],
      with_sluggable: true,
    },
    category_country: {
      sluggable_types: ["Category", "Country"],
      with_sluggable: true,
    },
    category_country_city: {
      sluggable_types: ["Category", "Country", "City"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        let citySlugObj = await AppDataSource.createQueryBuilder(Slug, "slugs")
          .select("slugs")
          .where("slug = :slug", { slug: slugs[2] })
          .orderBy("slugs.sluggable_type", "DESC")
          .getOne();

        const state = await AppDataSource.createQueryBuilder(State, "state")
          .select(["state.country_id"])
          .where("state.id = :id", { id: citySlugObj?.sluggable_id })
          .getRawOne();
        return state;
      },
    },
  };
}

export function validationRulesCostListing() {
  return {
    all: {
      sluggable_types: [],
      with_sluggable: false,
    },
    country: {
      sluggable_types: ["Country"],
      with_sluggable: true,
    },
  };
}

export function validationRulesQuestionListing() {
  return {
    all_questions_listing: {
      sluggable_types: [],
      with_sluggable: true,
    },
    category_questions_listing: {
      sluggable_types: ["Category"],
      with_sluggable: true,
    },
  };
}

export function validationRulesForSendingLeads() {
  const areaRepo = container.cradle.areaRepo;
  const categoryRepo = container.cradle.categoryRepo;

  return {
    translated_blog_page: {
      sluggable_types: [],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const languages = ["hi", "ar", "fr", "de", "tr", "bn"];
        const languageRegex = languages.join("|");
        const urlRegex = new RegExp(`^\/(${languageRegex})?\/blog`, "i");
        const isValid = urlRegex.test(originalUrl);
        return {
          isValid: isValid,
        };
      },
    },
    blog_page: {
      sluggable_types: [],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainBlog =
          originalUrl.indexOf("/blog") > -1 ? true : false;
        return {
          isValid: IsUrlContainBlog,
        };
      },
    },
    questions_listing: {
      sluggable_types: [],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainQuestions =
          originalUrl.indexOf("/questions") > -1 ? true : false;
        return {
          isValid: IsUrlContainQuestions,
        };
      },
    },
    ppc_websites: {
      sluggable_types: [],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("clinicspots.in") > -1 ||
          originalUrl.indexOf("apollohospitals/") > -1 ||
          originalUrl.indexOf("hospitals.support") > -1;
        return {
          isValid: IsUrlContainClinic,
        };
      },
    },
    ask_question: {
      sluggable_types: [],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/question") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
        };
      },
    },
    clinic_profile: {
      sluggable_types: ["Facility"],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinic") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
        };
      },
    },
    hospital_profile: {
      sluggable_types: ["Facility"],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospital") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
        };
      },
    },
    hospital_profile_doctors: {
      sluggable_types: ["Facility", "Category"],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospital") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
        };
      },
    },
    doctor_profile: {
      sluggable_types: ["Doctor"],
      with_sluggable: false,
      callback_validation: async (originalUrl: string) => {
        const IsUrlContainDoctor =
          originalUrl.indexOf("/doctor") > -1 ? true : false;
        return {
          isValid: IsUrlContainDoctor,
        };
      },
    },
    service_country: {
      sluggable_types: ["Service", "Country"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const service = await AppDataSource.createQueryBuilder()
          .select("services.has_country_page AS has_country_page")
          .from(Service, "services")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: service?.has_country_page === 1 || false,
          service: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    service_city: {
      sluggable_types: ["Service", "City"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const service = await AppDataSource.createQueryBuilder()
          .select("services.has_city_page AS has_city_page")
          .from(Service, "services")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: service?.has_city_page === 1 || false,
          service: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    service_area: {
      sluggable_types: ["Service", "City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const service = await getQueryManager()
          .createQueryBuilder(Service, "services")
          .select("services.has_area_page AS has_area_page")
          .where("services.id = :id", { id: slugs[0].sluggable_id })
          .getRawOne();

        const isAreaBelongsToCity = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .select("area.id AS id")
          .where("area.id = :areaId AND area.city_id = :cityId", {
            areaId: slugs[2].sluggable_id,
            cityId: slugs[1].sluggable_id,
          })
          .getRawOne();
        const isServiceAreaPageEnabled =
          service.has_area_page === 1 ? true : false;
        const area = await areaRepo.getAreaById(slugs[2].sluggable_id);

        return {
          isValid: isAreaBelongsToCity && isServiceAreaPageEnabled,
          service: slugs[0],
          city_state_country: slugs[1],
          area,
        };
      },
    },
    specialization_country: {
      sluggable_types: ["Specialization", "Country"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const specialization = await AppDataSource.createQueryBuilder()
          .select("specializations.has_country_page AS has_country_page")
          .from(Specialization, "specializations")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: specialization?.has_country_page === 1 || false,
          specialization: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    specialization_city: {
      sluggable_types: ["Specialization", "City"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const specialization = await AppDataSource.createQueryBuilder()
          .select("specializations.has_city_page AS has_city_page")
          .from(Specialization, "specializations")
          .where({ id: slugs[0].sluggable_id })
          .getRawOne();
        return {
          isValid: specialization?.has_city_page === 1 || false,
          specialization: slugs[0],
          city_state_country: slugs[1],
        };
      },
    },
    specialization_area: {
      sluggable_types: ["Specialization", "City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        _originalUrl: string,
        slugs: { slug: string }
      ) => {
        const specialization = await getQueryManager()
          .createQueryBuilder(Specialization, "specializations")
          .select("specializations.has_area_page AS has_area_page")
          .where("specializations.id = :id", { id: slugs[0].sluggable_id })
          .getRawOne();

        const isAreaBelongsToCity = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .select("area.id AS id")
          .where("area.id = :areaId AND area.city_id = :cityId", {
            areaId: slugs[2].sluggable_id,
            cityId: slugs[1].sluggable_id,
          })
          .getRawOne();

        const isSpecializationAreaPageEnabled =
          specialization.has_area_page === 1 ? true : false;

        const area = await areaRepo.getAreaById(slugs[2].sluggable_id);
        return {
          isValid: isAreaBelongsToCity && isSpecializationAreaPageEnabled,
          specialization: slugs[0],
          city_state_country: slugs[1],
          area,
        };
      },
    },
    hospital_india: {
      sluggable_types: [],
      callback_validation: async (
        originalUrl: string,
        _slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
        };
      },
    },
    clinic_india: {
      sluggable_types: [],
      callback_validation: async (
        originalUrl: string,
        _slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
        };
      },
    },
    hospital_category_india_listing: {
      sluggable_types: ["Category"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        if (slugs?.[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs[0]?.slug);

          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            category,
          };
        }
        return;
      },
    },
    clinic_category_india_listing: {
      sluggable_types: ["Category"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs?.[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);

          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainClinic && IsCategoryHasListingType,
            category: slugs[0],
          };
        }
        return;
      },
    },
    hospital_city_listing: {
      sluggable_types: ["City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
        };
      },
    },
    clinic_city_listing: {
      sluggable_types: ["City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
        };
      },
    },
    hospital_area_listing: {
      sluggable_types: ["City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const area = await areaRepo.getAreaBySlug(slugs?.[1]?.slug);

        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
          area,
        };
      },
    },
    clinic_area_listing: {
      sluggable_types: ["City", "Area"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const area = await areaRepo.getAreaBySlug(slugs?.[1]?.slug);
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
          area,
        };
      },
    },
    hospital_state_listing: {
      sluggable_types: ["State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
        };
      },
    },
    clinic_state_listing: {
      sluggable_types: ["State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
        };
      },
    },
    hospital_country_listing: {
      sluggable_types: ["Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        return {
          isValid: IsUrlContainHospital,
          city_state_country: slugs[0],
        };
      },
    },
    clinic_country_listing: {
      sluggable_types: ["Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        return {
          isValid: IsUrlContainClinic,
          city_state_country: slugs[0],
        };
      },
    },
    hospital_category_city_listing: {
      sluggable_types: ["Category", "City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return;
      },
    },
    clinic_category_city_listing: {
      sluggable_types: ["Category", "City"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;

          return {
            isValid: IsUrlContainClinic && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return;
      },
    },
    hospital_category_state_listing: {
      sluggable_types: ["Category", "State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return {
          isValid: false,
        };
      },
    },
    clinic_category_state_listing: {
      sluggable_types: ["Category", "State"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs?.[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        return {
          isValid: false,
        };
      },
    },
    hospital_category_country_listing: {
      sluggable_types: ["Category", "Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainHospital =
          originalUrl.indexOf("/hospitals") > -1 ? true : false;

        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs[0]?.slug);

          const IsCategoryHasListingType =
            category?.facility_listing_type === "Hospital" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainHospital && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        throw new Error("Second Element in array should be of type Category");
      },
    },
    clinic_category_country_listing: {
      sluggable_types: ["Category", "Country"],
      with_sluggable: true,
      callback_validation: async (
        originalUrl: string,
        slugs: { slug: string }
      ) => {
        const IsUrlContainClinic =
          originalUrl.indexOf("/clinics") > -1 ? true : false;
        if (slugs[0]?.sluggable_type === "Category") {
          // Second element in slugs array will always be category
          const category: GetCategoryEntity =
            await categoryRepo.getCategoryBySlug(slugs[0]?.slug);
          const IsCategoryHasListingType =
            category?.facility_listing_type === "Clinic" ||
            category?.facility_listing_type === "Both"
              ? true
              : false;
          return {
            isValid: IsUrlContainClinic && IsCategoryHasListingType,
            city_state_country: slugs[1],
            category,
          };
        }
        throw new Error("Second Element in array should be of type Category");
      },
    },
  };
}
