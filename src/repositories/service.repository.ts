import { getQueryManager } from "../core/dataLayes/manager";
import { Service } from "../entity/service.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import redis from "../plugins/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import logger from "../loaders/logger";
import { Faq, Tag, Taggable } from "../entity";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
class ServiceRepository {
  async getServiceBySlug(serviceSlug: string) {
    try {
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
    } catch (error: any) {
      handleDbException(error);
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
              EX: 60 * 60 * 24 * 7,
            }
          );
        return services;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getServiceById(serviceId: number) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.SERVICE_BY_ID}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const service = await getQueryManager()
          .createQueryBuilder(Service, "service")
          .select(["service.*", "slug.slug AS service_slug"])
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
              EX: 30 * (60 * 60 * 24), //30 days
            }
          );
        return service;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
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
      throw new DbException({ message: error?.message });
    }
  }

  async getServiceCategory(serId: number | undefined) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.SERVICE_CATEGORY}:${ASSISTED_KEYS.SERVICE_ID}#${serId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const service = await getQueryManager()
          .createQueryBuilder(Categorizable, "categorizable")
          .select([
            "slug.slug AS slug",
            "categorizable.category_id AS category_id",
            "category.name AS category_name",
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
        if (service)
          await redis.set(
            `${REDIS_KEYS.SERVICE_CATEGORY}:${ASSISTED_KEYS.SERVICE_ID}#${serId}`,
            JSON.stringify(service),
            {
              EX: 30 * (60 * 60 * 24), //30 days
            }
          );
        return service;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default ServiceRepository;
