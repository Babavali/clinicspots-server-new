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
  Doctor,
  Facility,
  Faq,
  ServiceProvider,
  State,
  Tag,
  Taggable,
} from "../entity";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { redisClient } from "../loaders/redis";
import {
  GetCategoryEntity,
  GetServiceEntity,
  GetStateEntity,
} from "../types/GetEntity.type";
import { sendRedisResponse } from "../utils/index.util";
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

          await redis.set(
            `${REDIS_KEYS.SERVICE_BY_SLUG}:${ASSISTED_KEYS.SERVICE_SLUG}#${serviceSlug}`,
            JSON.stringify(slug),
            {
              EX: EXPIRY.SIXTY_DAYS,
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
            EX: EXPIRY.THIRTY_DAYS,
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

  async getServicesOfCountryByServiceIds(
    countryId: number | undefined,
    serviceIds: number[]
  ): Promise<{ id: number; name: string; slug: string }[]> {
    try {
      if (countryId && serviceIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SERVICES_OF_COUNTRY}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.SERVICE,
            this.getServicesOfCountryByServiceIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SERVICE,
            this.getServicesOfCountryByServiceIds.name
          );

          let services = getQueryManager()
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
            .innerJoin(State, "state", "state.id = city.state_id")
            .where("state.country_id = :countryId", { countryId })
            .andWhere("service.status_id = 1")
            .andWhere("service.has_country_page = 1")
            .andWhere("serviceProvider.service_id IN (:...serviceIds)", {
              serviceIds,
            })
            .groupBy("service.id");

          if (countryId !== COUNTRY_ID.INDIA)
            services.having("COUNT(DISTINCT doctor.id) > 5");
          else {
            services.having("COUNT(DISTINCT doctor.id) > 10");
          }

          const servicesList = await services.limit(10).getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.SERVICES_OF_COUNTRY}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`,
            JSON.stringify(servicesList),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return servicesList;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getServicesOfCityByServiceIds(
    cityId: number | undefined,
    serviceIds: number[]
  ): Promise<{ id: number; name: string; slug: string }[]> {
    try {
      if (cityId && serviceIds.length > 0) {
        const redisKey = `${REDIS_KEYS.SERVICES_OF_COUNTRY}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getServicesOfCityByServiceIds.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SERVICE, this.getServicesOfCityByServiceIds.name);

          let services = getQueryManager()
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
            .where("doctor.city_id = :cityId", { cityId })
            .andWhere("service.status_id = 1")
            .andWhere("service.has_city_page = 1")
            .andWhere("serviceProvider.service_id IN (:...serviceIds)", {
              serviceIds,
            })
            .groupBy("service.id")
            .having("COUNT(DISTINCT doctor.id) > 5");

          const servicesList = await services.limit(10).getRawMany();

          await redisClient.set(redisKey, JSON.stringify(servicesList), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });

          return servicesList;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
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
            EX: EXPIRY.SIXTY_DAYS,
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
                EX: EXPIRY.THIRTY_DAYS,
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

  async searchServices(keyword: string) {
    try {
      const service = await getQueryManager()
        .createQueryBuilder(Service, "service")
        .select(["service.id AS id", "service.name AS name"])
        .where("service.name LIKE :keyword", { keyword: `%${keyword}%` })
        .getRawMany();

      return service;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServiceOnlyParentCategories(
    serId: number | undefined
  ): Promise<{ id: number; name: string; slug: string }[]> {
    try {
      let categories: { id: number; name: string; slug: string }[] = [];

      if (serId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.SERVICE_CATEGORIES}:${ASSISTED_KEYS.SERVICE_ID}#${serId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.SERVICE, this.getServiceOnlyParentCategories.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SERVICE,
            this.getServiceOnlyParentCategories.name
          );

          const result = await getQueryManager()
            .createQueryBuilder(Categorizable, "categorizable")
            .select([
              "categorizable.category_id AS id",
              "category.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = categorizable.category_id AND slug.sluggable_type = 'Category'"
            )
            .leftJoin(
              Category,
              "category",
              "category.id = categorizable.category_id"
            )
            .where(
              "categorizable.categorizable_id = :serId AND categorizable.categorizable_type = 'Service'",
              { serId }
            )
            .andWhere("category.parent_id IS NULL")
            .getRawOne();

          if (result?.lenght > 0) categories = result;

          await redis.set(
            `${REDIS_KEYS.SERVICE_CATEGORIES}:${ASSISTED_KEYS.SERVICE_ID}#${serId}`,
            JSON.stringify(categories),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return categories;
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
}

export default ServiceRepository;
