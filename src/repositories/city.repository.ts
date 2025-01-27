import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Area,
  Categorizable,
  Category,
  City,
  Country,
  Doctor,
  Facility,
  ServiceProvider,
  Service,
  Specialization,
  SpecializationOwner,
  State,
  Cost,
  Page,
} from "../entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import {
  GetAreaEntity,
  GetCategoryEntity,
  GetCityEntity,
  GetCostEntity,
  GetCountryEntity,
  GetServiceEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { sendRedisResponse } from "../utils/index.util";
import { container } from "../loaders/container";
class CityRepository {
  protected categoryRepo = container.cradle.categoryRepo;

  async getCityBySlug(slug: string): Promise<GetCityEntity> {
    try {
      let result: GetCityEntity = null;

      if (slug) {
        const redisKey = `${REDIS_KEYS.CITY_BY_SLUG}:${ASSISTED_KEYS.CITY_SLUG}:${slug}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCityBySlug.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCityBySlug.name);

          const city = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
            .innerJoin("slug.city", "city")
            .where("slug = :slug", { slug })
            .andWhere("slug.sluggable_type = 'City'")
            .getRawOne();

          if (city) result = city;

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

  async getCostPagesByCityId(
    cityId: number | undefined,
    serviceIds: number[] | undefined
  ): Promise<GetCostEntity[]> {
    try {
      let result: GetCostEntity[] = [];

      if (serviceIds && serviceIds.length > 0 && cityId) {
        const redisKey = `${REDIS_KEYS.COST_CITY_PAGES}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}:${ASSISTED_KEYS.CITY_ID}#${cityId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCostPagesByCityId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCostPagesByCityId.name);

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
            .innerJoin(City, "city", "city.id = location_id")
            .where("service.id IN (:...serviceIds)", { serviceIds })
            .andWhere("location_id = :cityId AND location_type = 'City'", {
              cityId,
            })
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

  async getSpecializationsHavingDoctorsByCategoryIdCityId(
    categoryId: number | undefined,
    cityId?: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (categoryId) {
        let redisKey = `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;

        if (cityId) redisKey += `:${ASSISTED_KEYS.CITY_ID}#${cityId}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CITY,
            this.getSpecializationsHavingDoctorsByCategoryIdCityId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CITY,
            this.getSpecializationsHavingDoctorsByCategoryIdCityId.name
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
            .andWhere("spec.has_city_page = 1")
            .groupBy("specOwner.specialization_id")
            .addGroupBy("spec.id")
            .having("COUNT(DISTINCT doctor.id) > 3")
            .limit(10);

          if (cityId) {
            specializationQB = specializationQB.andWhere(
              "doctor.city_id = :cityId",
              { cityId }
            );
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

  async getCityById(cityId: number): Promise<GetCityEntity> {
    try {
      if (cityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CITY_BY_ID}:${ASSISTED_KEYS.CITY_ID}:${cityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCityById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCityById.name);

          const city = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .where("city.id = :cityId", { cityId })
            .getRawOne();

          await redisClient.set(
            `${REDIS_KEYS.CITY_BY_ID}:${ASSISTED_KEYS.CITY_ID}:${cityId}`,
            JSON.stringify(city),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return city;
        }
      }

      return null;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getCityByAreaId(areaId: number | undefined): Promise<{
    id: number;
    name: string;
    slug: string;
  } | null> {
    try {
      if (areaId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CITY_BY_AREA_ID}:${ASSISTED_KEYS.AREA_ID}#${areaId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCityByAreaId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCityByAreaId.name);

          const city = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
            .innerJoin(Area, "area", "area.city_id = city.id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .where("area.id = :id", { id: areaId })
            .getRawOne();

          await redisClient.set(
            `${REDIS_KEYS.CITY_BY_AREA_ID}:${ASSISTED_KEYS.AREA_ID}#${areaId}`,
            JSON.stringify(city),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return city;
        }
      }

      return null;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getParentCategoriesHavingFacilitiesByCityId(
    cityId: number | undefined,
    facilityType: FACILITY_TYPE
  ): Promise<GetCategoryEntity[]> {
    try {
      let result: {
        id: number;
        name: string;
        slug: string;
        facility_listing_type: string;
      }[] = [];

      if (cityId && facilityType) {
        const redisKey = `${REDIS_KEYS.PARENT_CATEGORIES_HAVING_FACILITIES}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CITY,
            this.getParentCategoriesHavingFacilitiesByCityId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CITY,
            this.getParentCategoriesHavingFacilitiesByCityId.name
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
              "category.id = categorizable.category_id AND (category.facility_listing_type = :facilityType OR category.facility_listing_type = 'Both')",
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
            .andWhere("facility.city_id = :cityId", { cityId })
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

  async getAreasByCityId(cityId: number | undefined): Promise<GetAreaEntity[]> {
    try {
      let result: GetAreaEntity[] = [];

      if (cityId) {
        const redisKey = `${REDIS_KEYS.AREAS_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getAreasByCityId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getAreasByCityId.name);

          const areas = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select(["area.id AS id", "area.name AS name", "slug.slug AS slug"])
            .innerJoin(City, "city", "city.id = area.city_id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
            )
            .where("city.id = :cityId", { cityId })
            .getRawMany();

          if (areas.length > 0) result = areas;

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

  async getCountryByCityId(
    cityId: number | undefined
  ): Promise<GetCountryEntity> {
    try {
      if (cityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COUNTRY_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCountryByCityId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCountryByCityId.name);

          const country = await getQueryManager()
            .createQueryBuilder(Country, "country")
            .select([
              "country.id AS id",
              "country.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(State, "state", "state.country_id = country.id")
            .innerJoin(City, "city", "city.state_id = state.id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
            )
            .where("city.id = :cityId", { cityId })
            .getRawOne();

          await redisClient.set(
            `${REDIS_KEYS.COUNTRY_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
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

  async getTopSpecializationsHavingDoctorsByCityId(
    cityId: number | undefined,
    excludingSpecIds?: number[]
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (cityId) {
        let redisKey = `${REDIS_KEYS.TOP_SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`;

        if (excludingSpecIds && excludingSpecIds.length > 0) {
          redisKey += `:${ASSISTED_KEYS.EXCLUDING_SPEC_IDS}#${excludingSpecIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CITY,
            this.getTopSpecializationsHavingDoctorsByCityId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CITY,
            this.getTopSpecializationsHavingDoctorsByCityId.name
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
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
            )
            .where("doctor.city_id = :cityId", { cityId })
            .andWhere("specialization.is_top_specialization = 1")
            .andWhere("specialization.has_city_page = 1")
            .andWhere("specialization.status_id = 1")
            .andWhere("doctor.status_id = 1");

          if (excludingSpecIds && excludingSpecIds.length > 0) {
            specializationsQB = specializationsQB.andWhere(
              "specialization.id NOT IN (:...excludingSpecIds)",
              { excludingSpecIds }
            );
          }

          const specializations = await specializationsQB
            .groupBy("specOwner.specialization_id")
            .addGroupBy("specialization.id")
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

  async getSpecializationsHavingDoctorsByCityId(
    cityId: number | undefined,
    specIds?: number[]
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (cityId) {
        let redisKey = `${REDIS_KEYS.SPECIALIZATIONS_OF_CITY}:${ASSISTED_KEYS.CITY_ID}#${cityId}`;

        if (specIds && specIds?.length > 0) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`;
        } else {
          return [];
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CITY,
            this.getSpecializationsHavingDoctorsByCityId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CITY,
            this.getSpecializationsHavingDoctorsByCityId.name
          );

          let specializationQB = getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select([
              "specialization.id AS id",
              "specialization.adjective AS name",
              "slug.slug AS slug",
              "COUNT(DISTINCT doctor.id)",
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
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
            )
            .where("doctor.city_id = :cityId", { cityId });

          if (specIds?.length > 0) {
            specializationQB = specializationQB.andWhere(
              "specOwner.specialization_id IN (:...specIds)",
              {
                specIds,
              }
            );
          }

          const specializations = await specializationQB
            .andWhere("doctor.status_id = 1")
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

  async getServicesHavingDoctorsByCityId(
    cityId: number | undefined,
    serviceIds?: number[]
  ): Promise<GetServiceEntity[]> {
    try {
      let result: GetServiceEntity[] = [];

      if (cityId) {
        let redisKey = `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`;

        if (serviceIds && serviceIds.length > 0) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getServicesHavingDoctorsByCityId.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getServicesHavingDoctorsByCityId.name);

          let servicesQB = getQueryManager()
            .createQueryBuilder(Service, "service")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              ServiceProvider,
              "serviceProvider",
              "serviceProvider.service_id = service.id"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'service'"
            )
            .innerJoin(City, "city", "city.id = doctor.city_id")
            .where("city.id = :cityId", { cityId })
            .andWhere("doctor.status_id = 1")
            .andWhere("service.status_id = 1")
            .andWhere("service.has_city_page = 1")
            .groupBy("service.id")
            .having("COUNT(DISTINCT doctor.id) > 3");

          if (serviceIds && serviceIds?.length > 0)
            servicesQB = servicesQB.andWhere(
              "serviceProvider.service_id IN (:...serviceIds)",
              {
                serviceIds,
              }
            );

          const servicesResult = await servicesQB.limit(10).getRawMany();

          if (servicesResult.length > 0) result = servicesResult;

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

  async getServicesHavingDoctorsByAreaId(
    areaId: number | undefined,
    serviceIds?: number[]
  ): Promise<GetServiceEntity[]> {
    try {
      let result: GetServiceEntity[] = [];

      if (areaId) {
        let redisKey = `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`;

        if (serviceIds && serviceIds.length > 0) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getServicesHavingDoctorsByAreaId.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getServicesHavingDoctorsByAreaId.name);

          let servicesQB = getQueryManager()
            .createQueryBuilder(Service, "service")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              ServiceProvider,
              "serviceProvider",
              "serviceProvider.service_id = service.id"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'service'"
            )
            .innerJoin(City, "city", "city.id = doctor.city_id")
            .innerJoin(Area, "area", "city.id = area.city_id")
            .where("area.id = :areaId", { areaId })
            .andWhere("doctor.status_id = 1")
            .andWhere("service.status_id = 1")
            .andWhere("service.has_city_page = 1")
            .groupBy("service.id")
            .having("COUNT(DISTINCT doctor.id) > 3");

          if (serviceIds && serviceIds?.length > 0)
            servicesQB = servicesQB.andWhere(
              "serviceProvider.service_id IN (:...serviceIds)",
              {
                serviceIds,
              }
            );

          const servicesResult = await servicesQB.limit(10).getRawMany();

          if (servicesResult.length > 0) result = servicesResult;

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

  async getCityByName(name: string) {
    try {
      if (name) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CITY_BY_NAME}:${ASSISTED_KEYS.CITY_NAME}:${name}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCityByName.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCityByName.name);

          const city = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id AS id", "city.name AS name"])
            .where("city.name = :name", {
              name,
            })
            .getRawOne();

          if (city)
            await redisClient.set(
              `${REDIS_KEYS.CITY_BY_NAME}:${ASSISTED_KEYS.CITY_NAME}:${name}`,
              JSON.stringify(city),
              {
                EX: EXPIRY.FOURTEEN_DAYS,
              }
            );

          return city;
        }
      }

      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCitiesAndSlugsByCityNames(cityNames: string[]): Promise<{ name: string; slug: string }[]> {
    try {
      if (!cityNames || cityNames.length === 0) {
        return [];
      }
  
      const redisKey = `${REDIS_KEYS.CITY_BY_NAME}:${ASSISTED_KEYS.CITY_NAME}:${cityNames.join(",")}`;
      const cacheResults = await redisClient.get(redisKey);
  
      if (cacheResults) {
        logCacheHit(ENTITY.CITY, this.getCitiesAndSlugsByCityNames.name);
  
        // Parse and return the cached results
        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CITY, this.getCitiesAndSlugsByCityNames.name);
  
        // Query to get city names and their corresponding slugs
        const citiesAndSlugs = await getQueryManager()
          .createQueryBuilder(Slug, "slug")
          .select(["city.name AS name", "slug.slug AS slug"]) // Only select name and slug
          .innerJoin("slug.city", "city")
          .where("city.name IN (:...cityNames)", { cityNames })
          .andWhere("slug.sluggable_type = 'City'")
          .getRawMany();
  
        if (citiesAndSlugs && citiesAndSlugs.length > 0) {
          // Cache the result
          await redisClient.set(redisKey, JSON.stringify(citiesAndSlugs), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
          
          return citiesAndSlugs;
        }
        return [];
      }
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchExactCityByNameAndState(keyword: string, state?: string) {
    try {
      if (keyword) {
        let redisKey = `${REDIS_KEYS.SEARCH_EXACT_CITY_BY_State}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        if (state) redisKey += `:${ASSISTED_KEYS.STATE_NAME}#${state}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchExactCityByNameAndState.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchExactCityByNameAndState.name);
          let qb: any = getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "city.id AS id",
              "city.name AS name",
              "slug.slug AS slug",
              "city.name AS city_name",
              "state.name AS state_name",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .innerJoin(State, "state", "state.id = city.state_id")
            .where("city.name LIKE :city_name", { city_name: `${keyword}%` });
          if (state)
            qb = qb
              .andWhere("state.name LIKE :state_name", {
                state_name: `%${state}%`,
              })
              .orderBy("city.name", "ASC")
              .getRawMany();

          const result = await qb;
          if (result)
            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            });

          return result;
        }
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getCityObjByCityIds(cityIds: number[]) {
    try {
      if (cityIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CITIES_BY_CITY_IDS}:${ASSISTED_KEYS.CITY_IDS}#${cityIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCityObjByCityIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCityObjByCityIds.name);
          const citiesArr = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id, city.name, slug.slug AS city_slug"])
            .leftJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .where("city.id IN (:...ids)", {
              ids: cityIds,
            })
            .limit(5)
            .getRawMany();
          await redisClient.set(
            `${REDIS_KEYS.CITIES_BY_CITY_IDS}:${ASSISTED_KEYS.CITY_IDS}#${cityIds}`,
            JSON.stringify(citiesArr),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
          return citiesArr;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async searchCities(keyword: string) {
    try {
      if (keyword) {
        const redisKey = `${REDIS_KEYS.SEARCH_CITIES}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchCities.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchCities.name);
          const city = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "slug.id AS slug_id",
              "city.id AS id",
              "city.name AS name",
              "slug.slug AS slug",
              "state.name AS state_name",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .innerJoin(State, "state", "state.id = city.state_id")
            .where("city.name LIKE :keyword", { keyword: `${keyword}%` })
            .getRawMany();

          if (city)
            await redisClient.set(redisKey, JSON.stringify(city), {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            });

          return city;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
}
export default CityRepository;
