import { getQueryManager } from "../core/dataLayes/manager";
import { Service } from "../entity/service.entity";
import { Slug } from "../entity/slug.entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import redis from "../plugins/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import {
  City,
  Cost,
  Facility,
  Faq,
  Page,
  ServiceProvider,
  Specialization,
  State,
  Tag,
  Taggable,
} from "../entity";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import { redisClient } from "../loaders/redis";
import {
  GetCategoryEntity,
  GetCostEntity,
  GetServiceEntity,
  GetStateEntity,
} from "../types/GetEntity.type";
import { sendRedisResponse } from "../utils/index.util";
import { COUNTRY_ID } from "../utils/enums/location.enum";
class ServiceRepository {
  async getServiceBySlug(serviceSlug: string): Promise<GetServiceEntity> {
    try {
      if (serviceSlug) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.SERVICE_BY_SLUG}:${ASSISTED_KEYS.SERVICE_SLUG}#${serviceSlug}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getServiceBySlug.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getServiceBySlug.name);

          const slug = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "service.id AS id",
              "service.name AS name",
              "service.meta_data AS meta_data",
              "slug.slug AS slug",
            ])
            .innerJoin(Service, "service", "service.id = slug.sluggable_id")
            .where("slug = :serviceSlug", { serviceSlug })
            .andWhere("sluggable_type = 'Service'")
            .getRawOne();

          this.parseJSONFields(slug);

          await redis.set(
            `${REDIS_KEYS.SERVICE_BY_SLUG}:${ASSISTED_KEYS.SERVICE_SLUG}#${serviceSlug}`,
            JSON.stringify(slug),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
          return slug;
        }
      }

      return null;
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

  async getServiceRelatedFaqs(serviceId: number) {
    try {
      const Label = "Frequently Asked Questions";
      const cacheResults = await redis.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`
      );

      let faqs: { question: string; answer: string }[] = [];

      if (cacheResults) {
        logCacheHit(ENTITY.SERVICE, this.getServiceRelatedFaqs.name);

        faqs = JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.SERVICE, this.getServiceRelatedFaqs.name);

        faqs = await getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question, faq.answer"])
          .where("faq.status_id = 1")
          .innerJoin(
            Tag,
            "tags",
            "tags.owner_id = :serviceId AND tags.owner_type = 'Service'",
            { serviceId }
          )
          .innerJoin(
            Taggable,
            "taggable",
            "taggable.tag_id = tags.id AND taggable.taggable_type = 'Faq'"
          )
          .where("faq.id = taggable.taggable_id")
          .limit(8)
          .getRawMany();

        await redis.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`,
          JSON.stringify(faqs),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );
      }

      return { label: Label, data: faqs };
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServiceCountryPage(serviceIds: number[]) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.SERVICE_BY_IDS}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const services = await getQueryManager()
          .createQueryBuilder(Service, "service")
          .select(["slug.slug AS slug", "service.name AS name"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
          )
          .where(
            "service.id IN (:...serviceIds) AND service.has_country_page = 1 AND service.status_id = 1",
            { serviceIds }
          )
          .getRawMany();
        if (services.length > 0)
          await redis.set(
            `${REDIS_KEYS.SERVICE_BY_IDS}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`,
            JSON.stringify(services),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        return services;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoriesByServiceId(
    serviceId: number | undefined
  ): Promise<GetCategoryEntity[]> {
    try {
      let result: GetCategoryEntity[] = [];

      if (serviceId) {
        const redisKey = `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getCategoriesByServiceId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getCategoriesByServiceId.name);

          let category = await getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select([
              "cbl.category_id AS id",
              "category.name AS name",
              "slug.slug AS slug",
            ])
            .leftJoin(Slug, "slug", "slug.sluggable_id = category_id")
            .innerJoin(Category, "category", "category.id = slug.sluggable_id")
            .where("slug.sluggable_type = 'Category'")
            .andWhere(
              "cbl.categorizable_id = :serviceId AND cbl.categorizable_type = 'Service'",
              { serviceId }
            )
            .getRawMany();

          if (category.length > 0) result = category;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
  async getStatesByServiceIds(
    serviceIds: number[],
    facilityType: string
  ): Promise<GetStateEntity[]> {
    try {
      let result: GetStateEntity[] = [];

      if (serviceIds?.length > 0) {
        const redisKey = `${REDIS_KEYS.STATE_BY_SERVICE_IDS}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getStatesByServiceIds.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getStatesByServiceIds.name);

          const states = await getQueryManager()
            .createQueryBuilder(State, "state")
            .select([
              "state.id AS id",
              "state.name AS name",
              "state.country_id AS country_id",
              "slug.slug AS slug",
            ])
            .innerJoin(City, "city", "city.state_id = state.id")
            .innerJoin(Facility, "facility", "facility.city_id = city.id")
            .innerJoin(
              ServiceProvider,
              "serProvider",
              "serProvider.service_providers_id = facility.id AND serProvider.service_providers_type = 'Facility' AND serProvider.service_id IN (:...serviceIds)",
              { serviceIds }
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = state.id AND slug.sluggable_type = 'State'"
            )
            .where("facility.type = :facilityType", { facilityType })
            .andWhere("facility.status_id = 1")
            .getRawMany();

          if (states?.length > 0) result = states;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getServiceById(serviceId: number): Promise<GetServiceEntity> {
    try {
      if (serviceId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.SERVICE_BY_ID}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getServiceById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getServiceById.name);

          const service = await getQueryManager()
            .createQueryBuilder(Service, "service")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .where("service.id = :serviceId", { serviceId })
            .getRawOne();

          if (service)
            await redis.set(
              `${REDIS_KEYS.SERVICE_BY_ID}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`,
              JSON.stringify(service),
              {
                EX: EXPIRY.FOURTEEN_DAYS,
              }
            );

          return service;
        }
      }

      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchServices(keyword: string, doctorId?: number) {
    try {
      // if (keyword) {
      let redisKey = `${REDIS_KEYS.SEARCH_SERVICES}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
      if (doctorId) redisKey += `${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.AREA, this.searchServices.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.AREA, this.searchServices.name);
        let services = [];

        if (doctorId) {
          services = await getQueryManager()
            .createQueryBuilder(ServiceProvider, "serviceProvider")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Service,
              "service",
              "serviceProvider.service_id = service.id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .where("service.name LIKE :keyword", { keyword: `%${keyword}%` })
            .andWhere(
              "serviceProvider.service_providers_id = :doctorId AND serviceProvider.service_providers_type = 'Doctor'",
              { doctorId }
            )
            .getRawMany();
        }
        if (!doctorId || services.length === 0)
          services = await getQueryManager()
            .createQueryBuilder(Service, "service")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .where("service.name LIKE :keyword", { keyword: `%${keyword}%` })
            .getRawMany();

        if (services.length > 0)
          await redisClient.set(redisKey, JSON.stringify(services), {
            EX: EXPIRY.SEVEN_DAYS, //30 days
          });

        return services;
        // }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServiceOnlyParentCategories(
    serId: number | undefined
  ): Promise<GetCategoryEntity[]> {
    try {
      let categories: GetCategoryEntity[] = [];

      if (serId) {
        const redisKey = `${REDIS_KEYS.SERVICE_PARENT_CATEGORIES}:${ASSISTED_KEYS.SERVICE_ID}#${serId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getServiceOnlyParentCategories.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SERVICE,
            this.getServiceOnlyParentCategories.name
          );

          const result = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.category_id = category.id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where(
              "categorizable.categorizable_id = :serId AND categorizable.categorizable_type = 'Service'",
              { serId }
            )
            .andWhere("category.parent_id IS NULL")
            .getRawMany();

          if (result?.length > 0) categories = result;

          await redis.set(redisKey, JSON.stringify(categories), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return categories;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCountryCostPagesByServiceIds(
    serviceIds: number[] | undefined,
    countryId: number | undefined = COUNTRY_ID.INDIA
  ): Promise<GetCostEntity[]> {
    try {
      let result: GetCostEntity[] = [];

      if (serviceIds && serviceIds.length > 0) {
        let redisKey = `${REDIS_KEYS.COST_BY_SERVICE_IDS}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;

        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.SERVICE,
            this.getCountryCostPagesByServiceIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SERVICE,
            this.getCountryCostPagesByServiceIds.name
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
            ])
            .innerJoin(Page, "page", "page.id = cost.cost_page_id")
            .innerJoin(
              Service,
              "service",
              "service.id = cost.costable_id AND costable_type = 'Service'"
            )
            .where("service.id IN (:...serviceIds)", { serviceIds })
            .andWhere(
              "location_type = 'Country' and location_id = :countryId",
              { countryId }
            )
            .andWhere("page.is_active = 1")
            .limit(10)
            .getRawMany();

          if (costs?.length > 0) result = costs;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCityCostPageByServiceId(
    cityId: number | undefined,
    serviceId: number | undefined
  ): Promise<GetCostEntity> {
    try {
      let result: GetCostEntity = null;

      if (cityId && serviceId) {
        const redisKey = `${REDIS_KEYS.CITY_COST_BY_SERVICE_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getCityCostPageByServiceId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getCityCostPageByServiceId.name);

          const cost = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select([
              "cost_page_id AS id",
              "service.name AS name",
              "page.url AS slug",
              "cost.avg AS avg",
              "cost.min AS min",
              "cost.max AS max",
            ])
            .innerJoin(Page, "page", "page.id = cost.cost_page_id")
            .innerJoin(
              Service,
              "service",
              "service.id = cost.costable_id AND costable_type = 'Service'"
            )
            .where("service.id = :serviceId", { serviceId })
            .andWhere("location_type = 'City' and location_id = :cityId", {
              cityId,
            })
            .andWhere("page.is_active = 1")
            .limit(10)
            .getRawOne();

          if (cost) result = cost;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getFaqsByServiceId(serviceId: number): Promise<
    {
      id: number;
      question: string;
      answer: string;
    }[]
  > {
    try {
      let faqs: {
        id: number;
        question: string;
        answer: string;
      }[] = [];

      if (serviceId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getFaqsByServiceId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getFaqsByServiceId.name);

          faqs = await getQueryManager()
            .createQueryBuilder(Tag, "tag")
            .select([
              "faq.id AS id",
              "faq.question AS question",
              "faq.answer AS answer",
            ])
            .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
            .innerJoin(
              Faq,
              "faq",
              "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
            )
            .where("tag.owner_id = :serviceId AND tag.owner_type = 'Service'", {
              serviceId,
            })
            .andWhere("faq.status_id = 1")
            .orderBy("faq.updated_at", "DESC")
            .limit(10)
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`,
            JSON.stringify(faqs),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return faqs;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchSpecializations(keyword: string) {
    try {
      let redisKey = `${REDIS_KEYS.SEARCH_SPECIALIZATIONS}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.SPECIALIZATION, this.searchSpecializations.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.SPECIALIZATION, this.searchSpecializations.name);
        const specialization = await getQueryManager()
          .createQueryBuilder(Specialization, "spec")
          .select(["spec.id AS id", "spec.name AS name", "slug.slug AS slug"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = spec.id AND slug.sluggable_type = 'Specialization'"
          )
          .where("spec.name LIKE :keyword", { keyword: `%${keyword}%` })
          .getRawMany();

        if (specialization.length > 0)
          await redisClient.set(redisKey, JSON.stringify(specialization), {
            EX: EXPIRY.SEVEN_DAYS, //30 days
          });

        return specialization;
      }
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchCities(keyword: string) {
    try {
      let redisKey = `${REDIS_KEYS.SEARCH_CITIES}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.CITY, this.searchCities.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CITY, this.searchCities.name);
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
          )
          .where("city.name LIKE :keyword", { keyword: `%${keyword}%` })
          .getRawMany();

        if (city.length > 0)
          await redisClient.set(redisKey, JSON.stringify(city), {
            EX: EXPIRY.SEVEN_DAYS, //30 days
          });

        return city;
      }
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getAllServices() {
    try {
      return await getQueryManager()
        .createQueryBuilder(Service, "service")
        .select([
          "service.id AS id",
          "service.name AS name",
          "slug.slug AS slug",
        ])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
        )
        .getRawMany();
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
}

export default ServiceRepository;
