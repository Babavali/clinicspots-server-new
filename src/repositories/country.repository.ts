import { getQueryManager } from "../core/dataLayes/manager";
import { City, Country, Doctor, State } from "../entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { GetCityEntity, GetCountryEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
class CountryRepository {
  async getCountryBySlug(slug: string) {
    try {
      if (!slug) return {};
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
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return result;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getTopCitiesHavingDoctorsByCountryId(
    countryId: number | undefined
  ): Promise<GetCityEntity[]> {
    try {
      if (countryId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.TOP_CITIES}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.CITY,
            this.getTopCitiesHavingDoctorsByCountryId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CITY,
            this.getTopCitiesHavingDoctorsByCountryId.name
          );

          const topCities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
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
            .innerJoin(Doctor, "doc", "doc.city_id = city.id")
            .where("city.is_top_city = 1")
            .groupBy("city.id")
            .having("COUNT(DISTINCT doc.id) > 3")
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.TOP_CITIES}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`,
            JSON.stringify(topCities),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return topCities;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCountryById(countryId: number): Promise<GetCountryEntity> {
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
                EX: EXPIRY.SIXTY_DAYS,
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
}
export default CountryRepository;
