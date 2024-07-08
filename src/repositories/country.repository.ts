import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Categorizable,
  Category,
  City,
  Cost,
  Country,
  Doctor,
  Facility,
  Page,
  Service,
  ServiceProvider,
  Specialization,
  SpecializationOwner,
  State,
} from "../entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import {
  GetCategoryEntity,
  GetCityEntity,
  GetCostEntity,
  GetCountryEntity,
  GetServiceEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { sendRedisResponse } from "../utils/index.util";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { container } from "../loaders/container";
class CountryRepository {
  protected categoryRepo = container.cradle.categoryRepo;

  async getCountryBySlug(slug: string): Promise<GetCountryEntity> {
    try {
      let result: GetCountryEntity = null;

      if (slug) {
        const redisKey = `${REDIS_KEYS.COUNTRY_BY_SLUG}:${ASSISTED_KEYS.COUNTRY_SLUG}#${slug}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COUNTRY, this.getCountryBySlug.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COUNTRY, this.getCountryBySlug.name);

          const country = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "country.id AS id",
              "country.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin("slug.country", "country")
            .where("slug = :slug", { slug })
            .andWhere("slug.sluggable_type = 'Country'")
            .getRawOne();

          if (country) result = country;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCountryByPhoneCode(code: string) {
    try {
      if (!code) return {};
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_PHONE_CODE}:${ASSISTED_KEYS.PHONE_CODE}#${code}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COUNTRY, this.getCountryByPhoneCode.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COUNTRY, this.getCountryByPhoneCode.name);
        const result = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select([
            "country.id AS id",
            "country.name AS name",
            "country.phonecode AS phonecode",
          ])
          .where("country.code = :code", {
            code,
          })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_BY_PHONE_CODE}:${ASSISTED_KEYS.PHONE_CODE}#${code}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.FOURTEEN_DAYS, //30 days
          }
        );
        return result;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getTopCitiesCostPagesByCountryId(
    countryId: number | undefined,
    serviceIds: number[] | undefined
  ): Promise<GetCostEntity[]> {
    try {
      let result: GetCostEntity[] = [];

      if (serviceIds && serviceIds.length > 0 && countryId) {
        const redisKey = `${REDIS_KEYS.COST_TOP_CITIES}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getTopCitiesCostPagesByCountryId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getTopCitiesCostPagesByCountryId.name
          );

          const costs = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select([
              "cost_page_id AS id",
              "service.name AS name",
              "page.url AS slug",
              "avg AS avg",
              "min AS min",
              "max AS max",
              "city.name AS location_name",
            ])
            .innerJoin(Page, "page", "page.id = cost.cost_page_id")
            .innerJoin(
              Service,
              "service",
              "service.id = cost.costable_id AND costable_type = 'Service'"
            )
            .innerJoin(State, "state", "state.country_id = :countryId", {
              countryId,
            })
            .innerJoin(City, "city", "city.state_id = state.id")
            .where("service.id IN (:...serviceIds)", { serviceIds })
            .andWhere("location_id = city.id AND location_type = 'City'")
            .andWhere("page.is_active = 1")
            .andWhere("city.is_top_city = 1")
            .limit(10)
            .getRawMany();

          if (costs?.length > 0) result = costs;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCostPagesByCountryId(
    countryId: number | undefined,
    serviceIds: number[] | undefined
  ): Promise<GetCostEntity[]> {
    try {
      let result: GetCostEntity[] = [];

      if (serviceIds && serviceIds.length > 0 && countryId) {
        const redisKey = `${REDIS_KEYS.COST_COUNTRY_PAGES}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COUNTRY, this.getCostPagesByCountryId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COUNTRY, this.getCostPagesByCountryId.name);

          const costs = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select([
              "cost_page_id AS id",
              "service.name AS name",
              "page.url AS slug",
              "avg AS avg",
              "min AS min",
              "max AS max",
              "country.name AS location_name",
            ])
            .innerJoin(Page, "page", "page.id = cost.cost_page_id")
            .innerJoin(
              Service,
              "service",
              "service.id = cost.costable_id AND costable_type = 'Service'"
            )
            .innerJoin(Country, "country", "country.id = location_id")
            .where("service.id IN (:...serviceIds)", { serviceIds })
            .andWhere(
              "location_id = :countryId AND location_type = 'Country'",
              {
                countryId,
              }
            )
            .andWhere("page.is_active = 1")
            .limit(10)
            .getRawMany();

          if (costs?.length > 0) result = costs;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getTopCitiesHavingDoctorsByCountryId(
    countryId: number | undefined,
    serviceId?: number | undefined | null,
    specializationId?: number | undefined
  ): Promise<GetCityEntity[]> {
    try {
      let result: GetCityEntity[] = [];

      if (countryId) {
        let redisKey = `${REDIS_KEYS.TOP_CITIES_HAVING_DOCTORS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;

        if (serviceId) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`;
        }
        if (specializationId) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getTopCitiesHavingDoctorsByCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getTopCitiesHavingDoctorsByCountryId.name
          );

          let topCitiesQB = getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .innerJoin(
              State,
              "state",
              "state.id = city.state_id AND state.country_id = :countryId",
              { countryId }
            )
            .innerJoin(Doctor, "doc", "doc.city_id = city.id")
            .where("city.is_top_city = 1")
            .andWhere("doc.status_id = 1")
            .groupBy("city.id")
            .having("COUNT(DISTINCT doc.id) > 3");

          if (serviceId) {
            topCitiesQB = topCitiesQB
              .innerJoin(
                ServiceProvider,
                "servProv",
                "servProv.service_providers_id = doc.id AND servProv.service_providers_type = 'Doctor'"
              )
              .andWhere("servProv.service_id = :serviceId", { serviceId });
          }

          if (specializationId) {
            topCitiesQB = topCitiesQB
              .innerJoin(
                SpecializationOwner,
                "specOwner",
                "specOwner.specialization_owners_id = doc.id AND specOwner.specialization_owners_type = 'Doctor'"
              )
              .andWhere("specOwner.specialization_id = :specializationId", {
                specializationId,
              });
          }

          const topCities = await topCitiesQB.getRawMany();

          if (topCities.length > 0) result = topCities;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getTopSpecializationsHavingDoctorsByCountryId(
    countryId: number | undefined,
    excludingSpecIds?: number[]
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (countryId) {
        let redisKey = `${REDIS_KEYS.TOP_SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;

        if (excludingSpecIds && excludingSpecIds.length > 0) {
          redisKey += `:${ASSISTED_KEYS.EXCLUDING_SPEC_IDS}#${excludingSpecIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CITY,
            this.getTopSpecializationsHavingDoctorsByCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CITY,
            this.getTopSpecializationsHavingDoctorsByCountryId.name
          );

          let specializationsQB = getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select([
              "specialization.id AS id",
              "specialization.adjective AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_id = specialization.id"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = specOwner.specialization_owners_id AND specOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(City, "city", "city.id = doctor.city_id")
            .innerJoin(State, "state", "state.id = city.state_id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
            )
            .where("state.country_id = :countryId", { countryId })
            .andWhere("specialization.is_top_specialization = 1")
            .andWhere("specialization.has_country_page = 1");

          if (excludingSpecIds && excludingSpecIds.length > 0) {
            specializationsQB = specializationsQB.andWhere(
              "specialization.id NOT IN (:...excludingSpecIds)",
              { excludingSpecIds }
            );
          }

          const specializations = await specializationsQB
            .groupBy("specialization.id")
            .having("COUNT(DISTINCT doctor.id) > 3")
            .limit(10)
            .getRawMany();

          if (specializations.length > 0) result = specializations;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationsHavingDoctorsByCategoryIdCountryId(
    categoryId: number | undefined,
    countryId?: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (categoryId) {
        let redisKey = `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;

        if (countryId) redisKey += `:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getSpecializationsHavingDoctorsByCategoryIdCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getSpecializationsHavingDoctorsByCategoryIdCountryId.name
          );

          let specializationQB = getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select([
              "spec.id AS id",
              "spec.name AS name",
              "slug.slug AS slug",
              "COUNT(DISTINCT doctor.id) AS count",
            ])
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Specialization,
              "spec",
              "spec.id = specOwner.specialization_id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Specialization' AND slug.sluggable_id = spec.id"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = specOwner.specialization_owners_id AND doctor.status_id = 1"
            )
            .where(
              "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
              { categoryId }
            )
            .andWhere("spec.id = cbl.categorizable_id")
            .groupBy("specOwner.specialization_id")
            .addGroupBy("spec.id")
            .having("COUNT(DISTINCT doctor.id) > 3")
            .limit(10);

          if (countryId) {
            specializationQB = specializationQB
              .innerJoin(City, "city", "city.id = doctor.city_id")
              .innerJoin(State, "state", "state.id = city.state_id")
              .andWhere("state.country_id = :countryId", { countryId })
              .andWhere("spec.has_country_page = 1");
          }

          const specializations = await specializationQB.getRawMany();

          if (specializations.length > 0) result = specializations;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getParentCategoriesHavingFacilitiesByCountryId(
    countryId: number | undefined,
    facilityType: FACILITY_TYPE
  ): Promise<GetCategoryEntity[]> {
    try {
      let result: GetCategoryEntity[] = [];

      if (countryId && facilityType) {
        const redisKey = `${REDIS_KEYS.PARENT_CATEGORIES_HAVING_FACILITIES}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getParentCategoriesHavingFacilitiesByCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getParentCategoriesHavingFacilitiesByCountryId.name
          );

          const facilities = await getQueryManager()
            .createQueryBuilder(Facility, "facility")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
              "category.facility_listing_type AS facility_listing_type",
            ])
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility'"
            )
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.categorizable_type = 'Specialization' AND categorizable.categorizable_id = specOwner.specialization_id"
            )
            .innerJoin(
              Category,
              "category",
              "category.id = categorizable.category_id AND category.facility_listing_type = :facilityType",
              { facilityType: _.capitalize(facilityType) }
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("facility.type = :facilityType AND facility.status_id = 1", {
              facilityType: _.capitalize(facilityType),
            })
            .andWhere("facility.country_id = :countryId", { countryId })
            .andWhere("category.parent_id IS NULL")
            .groupBy("categorizable.category_id")
            .having("COUNT(DISTINCT facility.id) > 3")
            .limit(10)
            .getRawMany();

          if (facilities.length > 0) result = facilities;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getServicesHavingDoctorsByCountryId(
    countryId: number | undefined,
    serviceIds?: number[] | undefined
  ): Promise<GetServiceEntity[]> {
    try {
      let result: GetServiceEntity[] = [];

      if (countryId) {
        let redisKey = `${REDIS_KEYS.SERVICES_HAVING_DOCTORS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;

        if (serviceIds && serviceIds?.length > 0) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getServicesHavingDoctorsByCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getServicesHavingDoctorsByCountryId.name
          );

          let servicesQB = getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "service.id AS id",
              "service.name AS name",
              "service.meta_data AS meta_data",
              "slug.slug AS slug",
            ])
            .innerJoin(Doctor, "doc", "doc.city_id = city.id")
            .innerJoin(
              ServiceProvider,
              "servProv",
              "servProv.service_providers_id = doc.id AND servProv.service_providers_type = 'Doctor'"
            )
            .innerJoin(Service, "service", "servProv.service_id = service.id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .innerJoin(
              State,
              "state",
              "state.id = city.state_id AND state.country_id = :countryId",
              { countryId }
            )
            .where("city.is_top_city = 1")
            .andWhere("service.status_id = 1")
            .andWhere("service.has_country_page = 1")
            .groupBy("city.id")
            .addGroupBy("service.id")
            .having("COUNT(DISTINCT doc.id) > 3");

          if (serviceIds && serviceIds?.length > 0) {
            servicesQB = servicesQB.andWhere("service.id IN (:...serviceIds)", {
              serviceIds,
            });
          }

          const services = await servicesQB.limit(10).getRawMany();

          services.forEach((obj) => this.parseJSONFields(obj));

          if (services?.length > 0) result = services;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  parseJSONFields(obj) {
    for (const key in obj) {
      if (typeof obj[key] === "string") {
        try {
          obj[key] = JSON.parse(obj[key]);
        } catch (error) {
          // Do nothing if parsing fails
        }
      }
    }
  }

  async getSpecializationsHavingDoctorsByCountryId(
    countryId: number | undefined,
    specIds?: number[] | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (countryId) {
        let redisKey = `${REDIS_KEYS.SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;

        if (specIds && specIds?.length > 0) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getSpecializationsHavingDoctorsByCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getSpecializationsHavingDoctorsByCountryId.name
          );

          let specQB = getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "spec.id AS id",
              "spec.adjective AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(Doctor, "doc", "doc.city_id = city.id")
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_id = doc.id AND specOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Specialization,
              "spec",
              "specOwner.specialization_id = spec.id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = spec.id AND slug.sluggable_type = 'Specialization'"
            )
            .innerJoin(
              State,
              "state",
              "state.id = city.state_id AND state.country_id = :countryId",
              { countryId }
            )
            .where("city.is_top_city = 1")
            .groupBy("city.id")
            .having("COUNT(DISTINCT doc.id) > 3");

          if (specIds && specIds?.length > 0) {
            specQB = specQB.andWhere("spec.id IN (:...specIds)", {
              specIds,
            });
          }

          const specializations = await specQB.getRawMany();

          if (specializations?.length > 0) result = specializations;

          await redisClient.set(redisKey, JSON.stringify(specializations), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getTopCitiesHavingFacilitiesByCountryId(
    facilityType: FACILITY_TYPE,
    countryId: number | undefined,
    categoryId?: number | undefined
  ): Promise<GetCityEntity[]> {
    try {
      let result: GetCityEntity[] = [];

      if (countryId) {
        let redisKey = `${REDIS_KEYS.TOP_CITIES_HAVING_FACILITIES}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId};${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`;

        if (categoryId) {
          redisKey += `:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COUNTRY,
            this.getTopCitiesHavingFacilitiesByCountryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COUNTRY,
            this.getTopCitiesHavingFacilitiesByCountryId.name
          );

          let topCities;

          if (categoryId) {
            const topCitiesService = getQueryManager()
              .createQueryBuilder(City, "city")
              .select([
                "city.id AS id",
                "city.name AS name",
                "slug.slug AS slug",
              ])
              .leftJoin(
                Slug,
                "slug",
                "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
              )
              .innerJoin(
                State,
                "state",
                "state.id = city.state_id AND state.country_id = :countryId",
                { countryId }
              )
              .innerJoin(Facility, "facility", "facility.city_id = city.id")
              .where("city.is_top_city = 1")
              .andWhere("facility.type = :facilityType", {
                facilityType: _.capitalize(facilityType),
              })
              .andWhere("facility.status_id = 1")
              .innerJoin(
                ServiceProvider,
                "servProvider",
                "servProvider.service_providers_id = facility.id AND servProvider.service_providers_type = 'Facility'"
              )
              .innerJoin(
                Categorizable,
                "servCategorizable",
                "servCategorizable.categorizable_type = 'Service' AND servCategorizable.categorizable_id = servProvider.service_id"
              )
              .innerJoin(
                Category,
                "servCategory",
                "servCategory.id = servCategorizable.category_id AND (servCategory.facility_listing_type = :facilityType OR servCategory.facility_listing_type = 'Both')",
                { facilityType: _.capitalize(facilityType) }
              )
              .andWhere("servCategory.id = :categoryId", { categoryId })
              .groupBy("city.id")
              .having("COUNT(DISTINCT facility.id) > 3")
              .getRawMany();

            const topCitiesSpec = getQueryManager()
              .createQueryBuilder(City, "city")
              .select([
                "city.id AS id",
                "city.name AS name",
                "slug.slug AS slug",
              ])
              .leftJoin(
                Slug,
                "slug",
                "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
              )
              .innerJoin(
                State,
                "state",
                "state.id = city.state_id AND state.country_id = :countryId",
                { countryId }
              )
              .innerJoin(Facility, "facility", "facility.city_id = city.id")
              .where("city.is_top_city = 1")
              .andWhere("facility.type = :facilityType", {
                facilityType: _.capitalize(facilityType),
              })
              .andWhere("facility.status_id = 1")
              .innerJoin(
                SpecializationOwner,
                "specOwner",
                "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility'"
              )
              .innerJoin(
                Categorizable,
                "specCategorizable",
                "specCategorizable.categorizable_type = 'Specialization' AND specCategorizable.categorizable_id = specOwner.specialization_id"
              )
              .innerJoin(
                Category,
                "specCategory",
                "specCategory.id = specCategorizable.category_id AND (specCategory.facility_listing_type = :facilityType OR specCategory.facility_listing_type = 'Both')",
                { facilityType: _.capitalize(facilityType) }
              )
              .andWhere("specCategory.id = :categoryId", { categoryId })
              .groupBy("city.id")
              .having("COUNT(DISTINCT facility.id) > 3")
              .getRawMany();

            topCities = await Promise.all([topCitiesSpec, topCitiesService]);
            topCities = _.flattenDeep(topCities);
            topCities = _.uniqBy(topCities, function (city: GetCityEntity) {
              if (city) return city.id;
            });
          } else {
            topCities = await getQueryManager()
              .createQueryBuilder(City, "city")
              .select([
                "city.id AS id",
                "city.name AS name",
                "slug.slug AS slug",
              ])
              .innerJoin(
                State,
                "state",
                "state.id = city.state_id AND state.country_id = :countryId",
                { countryId }
              )
              .innerJoin(Facility, "facility", "facility.city_id = city.id")
              .innerJoin(
                Slug,
                "slug",
                "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
              )
              .where("city.is_top_city = 1")
              .andWhere("facility.type = :facilityType", {
                facilityType: _.capitalize(facilityType),
              })
              .andWhere("facility.status_id = 1")
              .groupBy("city.id")
              .having("COUNT(DISTINCT facility.id) > 3")
              .getRawMany();
          }

          if (topCities?.length > 0) result = topCities;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCountryById(
    countryId: number | undefined
  ): Promise<GetCountryEntity> {
    try {
      if (countryId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COUNTRY_BY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.COUNTRY, this.getCountryById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COUNTRY, this.getCountryById.name);

          const country = await getQueryManager()
            .createQueryBuilder(Country, "country")
            .select([
              "country.id AS id",
              "country.name AS name",
              "country.code AS code",
              "country.phonecode AS phonecode",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
            )
            .where("country.id = :id", { id: countryId })
            .getRawOne();

          if (country)
            await redisClient.set(
              `${REDIS_KEYS.COUNTRY_BY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`,
              JSON.stringify(country),
              {
                EX: EXPIRY.FOURTEEN_DAYS,
              }
            );

          return country;
        }
      }

      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCountryByCityId(cityId: number) {
    try {
      if (cityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COUNTRY_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}:${cityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.COUNTRY, this.getCountryByCityId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COUNTRY, this.getCountryByCityId.name);

          const country = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "country.id AS id",
              "country.code AS code",
              "country.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(State, "state", "city.state_id = state.id")
            .innerJoin(Country, "country", "state.country_id  = country.id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
            )
            .where("city.id = :cityId", { cityId })
            .getRawOne();

          await redisClient.set(
            `${REDIS_KEYS.COUNTRY_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}:${cityId}`,
            JSON.stringify(country),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return country;
        }
      }

      return null;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }
}
export default CountryRepository;
