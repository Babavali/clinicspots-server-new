import { getQueryManager } from "../core/dataLayes/manager";
import { City, Country, State } from "../entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import logger from "../loaders/logger";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
class CountryRepository {
  async getCountryBySlug(slug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_SLUG}:${ASSISTED_KEYS.COUNTRY_SLUG}#${slug}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COUNTRY, this.getCountryBySlug.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COUNTRY, "getCountryBySlug");

        const SLUG = await getQueryManager()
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
        if (SLUG)
          await redisClient.set(
            `${REDIS_KEYS.COUNTRY_BY_SLUG}:${ASSISTED_KEYS.COUNTRY_SLUG}#${slug}`,
            JSON.stringify(SLUG),
            {
              EX: EXPIRY.SIXTY_DAYS,
            }
          );
        return SLUG;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCountryByCityId(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_OBJ_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const country = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select([
            "country.id AS id",
            "slug.slug AS slug",
            "citySlug.slug AS citySlug",
            "country.name AS name",
          ])
          .innerJoin(State, "state", "state.country_id = country.id")
          .innerJoin(City, "city", "city.state_id = state.id")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
          )
          .innerJoin(
            Slug,
            "citySlug",
            "citySlug.sluggable_id = city.id AND citySlug.sluggable_type = 'City'"
          )
          .where("city.id = :id", { id: cityId })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_OBJ_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
          JSON.stringify(country),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return country;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryIdByCode(code: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_PHONE_CODE}:${ASSISTED_KEYS.PHONE_CODE}#${code}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return result;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryNameById(id: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_NAME_BY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const countryName = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select(["name"])
          .where("country.id = :id", { id })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_NAME_BY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${id}`,
          JSON.stringify(countryName),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return countryName;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryById(countryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
      );
      if (cacheResults) {
        logger.debug("[COUNTRY] Cache Hit <getCountryById>");

        return JSON.parse(cacheResults);
      } else {
        logger.debug("[COUNTRY] Cache Miss <getCountryById>");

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
              EX: EXPIRY.SIXTY_DAYS,
            }
          );
        return country;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
}
export default CountryRepository;
