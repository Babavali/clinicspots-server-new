import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { GetSlugEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { sendRedisResponse } from "../utils/index.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
class SlugRepository {
  async getEntityBySlug(entitySlug: string): Promise<GetSlugEntity> {
    try {
      let result: GetSlugEntity = null;

      if (entitySlug) {
        const redisKey = `${REDIS_KEYS.ENTITY_BY_SLUG}:${ASSISTED_KEYS.SLUG}#${entitySlug}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SLUG, this.getEntityBySlug.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SLUG, this.getEntityBySlug.name);

          const entity = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "slug.sluggable_id AS sluggable_id",
              "slug.sluggable_type AS sluggable_type",
              "slug.slug AS slug",
            ])
            .where("slug = :entitySlug", { entitySlug })
            .getRawOne();

          if (entity) result = entity;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getEntityBySluggableIdAndType(
    id: number,
    type: string
  ): Promise<GetSlugEntity> {
    try {
      let result: GetSlugEntity = null;

      if (id && type) {
        const redisKey = `${REDIS_KEYS.ENTITY_BY_SLUGGABLE_TYPE_AND_ID}:${ASSISTED_KEYS.SLUGGABLE_ID}#${id}:${ASSISTED_KEYS.SLUGGABLE_TYPE}#${type}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.SLUG, this.getEntityBySluggableIdAndType.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SLUG, this.getEntityBySluggableIdAndType.name);

          const entity = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "slug.sluggable_id AS sluggable_id",
              "slug.sluggable_type AS sluggable_type",
              "slug.slug AS slug",
            ])
            .where("sluggable_id = :id AND sluggable_type = :type", {
              id,
              type: _.startCase(type.toLowerCase()),
            })
            .getRawOne();

          if (entity) result = entity;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getSlugOfCategory(category: { id: number }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CATEGORY_SLUG}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .where("slugs.sluggable_type = 'Category'")
          .andWhere("slugs.sluggable_id = :id", { id: category.id })
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.CATEGORY_SLUG}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
          JSON.stringify(SLUG),
          {
            EX: EXPIRY.FOURTEEN_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getSlugOfCity(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITY_SLUG}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .where("slugs.sluggable_type = 'City'")
          .andWhere("slugs.sluggable_id = :cityId", { cityId })
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.CITY_SLUG}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
          JSON.stringify(SLUG),
          {
            EX: EXPIRY.FOURTEEN_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getSlugOfState(stateId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.STATE_SLUG}:${ASSISTED_KEYS.STATE_ID}#${stateId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .where("slugs.sluggable_type = 'State'")
          .andWhere("slugs.sluggable_id = :stateId", { stateId })
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.STATE_SLUG}:${ASSISTED_KEYS.STATE_ID}#${stateId}`,
          JSON.stringify(SLUG),
          {
            EX: EXPIRY.FOURTEEN_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getSlugOfCountry(countryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_SLUG}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .where("slugs.sluggable_type = 'Country'")
          .andWhere("slugs.sluggable_id = :countryId", { countryId })
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_SLUG}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`,
          JSON.stringify(SLUG),
          {
            EX: EXPIRY.FOURTEEN_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getEntityIdBySlugId(slugId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select([
          "slug.sluggable_id AS sluggable_id",
          "slug.sluggable_type AS sluggable_type",
          "slug.slug AS slug",
        ])
        .where("slug.id = :slugId", { slugId })
        .getRawOne();
    } catch (err: any) {
      throw handleDbException(err);
    }
  }
}

export default SlugRepository;
