import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
class SlugRepository {
  async getSlugBySlug(slug: string) {
    try {
      if (slug) {
        const cacheResults = await redisClient.get(`${REDIS_KEYS.SLUG}:${slug}`);

        if (cacheResults) {
          logCacheHit(ENTITY.SLUG, this.getSlugBySlug.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SLUG, this.getSlugBySlug.name);

          const SLUG = await getQueryManager()
            .createQueryBuilder(Slug, "slugs")
            .select("slugs")
            .where("slug = :slug", { slug })
            .orderBy("slugs.sluggable_type", "DESC")
            .getOne();

          await redisClient.set(
            `${REDIS_KEYS.SLUG}:${slug}`,
            JSON.stringify(SLUG),
            {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            }
          );

          return SLUG;
        }
      }

      return;
    } catch (err: any) {
      handleDbException(err);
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
            EX: EXPIRY.THIRTY_DAYS, //30 days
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
            EX: EXPIRY.THIRTY_DAYS, //30 days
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
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }
}

export default SlugRepository;
