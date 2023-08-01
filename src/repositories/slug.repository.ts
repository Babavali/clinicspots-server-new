import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
class SlugRepository {
  async getSlugBySlug(slug: string) {
    try {
      const cacheResults = await redisClient.get(`${REDIS_KEYS.SLUG}:${slug}`);
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUGS = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .select("slugs")
          .where("slug = :slug", { slug })
          .orderBy("slugs.sluggable_type", "DESC")
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.SLUG}:${slug}`,
          JSON.stringify(SLUGS),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return SLUGS;
      }
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfCategory(category: { id: number }) {
    try {
      console.log(category);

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
      throw new DbException({ message: err?.message });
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
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      throw new DbException({ message: err?.message });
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
      throw new DbException({ message: err?.message });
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
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfArea(areaId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.AREA_SLUG}:${ASSISTED_KEYS.AREA_ID}#${areaId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .where("slugs.sluggable_type = 'Area'")
          .andWhere("slugs.sluggable_id = :areaId", { areaId })
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.AREA_SLUG}:${ASSISTED_KEYS.AREA_ID}#${areaId}`,
          JSON.stringify(SLUG),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return SLUG;
      }
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }
}

export default SlugRepository;
