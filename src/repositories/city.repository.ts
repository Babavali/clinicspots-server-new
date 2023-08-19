import { getQueryManager } from "../core/dataLayes/manager";
import { Area, City, Country, State } from "../entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class CityRepository {
  async getCityBySlug(slug: string) {
    try {
      if (slug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SLUG}:${ASSISTED_KEYS.CITY_SLUG}:${slug}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getCityBySlug.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getCityBySlug.name);
          const SLUG = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
            .innerJoin("slug.city", "city")
            .where("slug = :slug", { slug })
            .andWhere("slug.sluggable_type = 'City'")
            .getRawOne();
          await redisClient.set(
            `${REDIS_KEYS.SLUG}:${ASSISTED_KEYS.CITY_SLUG}:${slug}`,
            JSON.stringify(SLUG),
            {
              EX: EXPIRY.THIRTY_DAYS,
            }
          );
          return SLUG;
        }
      }
      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCityById(
    cityId: number
  ): Promise<{ id: number; name: string; slug: string } | null
  > {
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
              EX: EXPIRY.SIXTY_DAYS,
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
    id: number; name: string; slug: string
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
            `${REDIS_KEYS.CITY_BY_AREA_ID}:${ASSISTED_KEYS.AREA_ID}#${areaId}`
            , JSON.stringify(city),
            {
              EX: EXPIRY.THIRTY_DAYS,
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

  async getCountryByCityId(cityId: number | undefined): Promise<{ id: number; name: string; slug: string } | null> {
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
                EX: EXPIRY.THIRTY_DAYS,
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

  async getTopCitiesByCountryId(
    countryId: number
  ): Promise<{ id: number; name: string; slug: string }[] | undefined> {
    try {
      if (countryId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.TOP_CITIES}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CITY, this.getTopCitiesByCountryId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CITY, this.getTopCitiesByCountryId.name);

          const topCities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id, city.name, slug.slug AS slug"])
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
            .where("city.is_top_city = 1")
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

      return;
    } catch (error: any) {
      handleDbException(error);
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
              EX: EXPIRY.THIRTY_DAYS,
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
}
export default CityRepository;
