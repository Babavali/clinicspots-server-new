import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";
class SlugRepository {
  async getSlugBySlug(slug: string) {
    try {
      const cacheResults = await redisClient.get(`${REDISKEYS.SLUG}:${slug}`);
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
          `${REDISKEYS.SLUG}:${slug}`,
          JSON.stringify(SLUGS),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return SLUGS;
      }
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfCategory(categoryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CATEGORY_SLUG}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slugs")
          .where("slugs.sluggable_type = 'Category'")
          .andWhere("slugs.sluggable_id = :categoryId", { categoryId })
          .getOne();

        await redisClient.set(
          `${REDISKEYS.CATEGORY_SLUG}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(SLUG),
          {
            EX: 60 * 60 * 24 * 30,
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
        `${REDISKEYS.CITY_SLUG}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}`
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
          `${REDISKEYS.CITY_SLUG}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}`,
          JSON.stringify(SLUG),
          {
            EX: 60 * 60 * 24 * 30,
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
        `${REDISKEYS.STATE_SLUG}:${ASSISTEDKEYSENUM.STATE_ID}#${stateId}`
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
          `${REDISKEYS.STATE_SLUG}:${ASSISTEDKEYSENUM.STATE_ID}#${stateId}`,
          JSON.stringify(SLUG),
          {
            EX: 60 * 60 * 24 * 30,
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
        `${REDISKEYS.COUNTRY_SLUG}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${countryId}`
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
          `${REDISKEYS.COUNTRY_SLUG}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${countryId}`,
          JSON.stringify(SLUG),
          {
            EX: 60 * 60 * 24 * 30,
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
        `${REDISKEYS.AREA_SLUG}:${ASSISTEDKEYSENUM.AREA_ID}#${areaId}`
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
          `${REDISKEYS.AREA_SLUG}:${ASSISTEDKEYSENUM.AREA_ID}#${areaId}`,
          JSON.stringify(SLUG),
          {
            EX: 60 * 60 * 24 * 30,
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
