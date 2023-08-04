import { getQueryManager } from "../core/dataLayes/manager";
import { Area, City } from "../entity";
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
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCityById(cityId: number) {
    try {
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
          .select(["id", "name"])
          .where("city.id = :id", { id: cityId })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.CITY_BY_ID}:${ASSISTED_KEYS.CITY_ID}:${cityId}`,
          JSON.stringify(city),
          {
            EX: EXPIRY.THIRTY_DAYS,
          }
        );
        return city;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getCityByAreaId(areaId: number | undefined) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITY_BY_AREA_ID}:${ASSISTED_KEYS.AREA_ID}:${areaId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.CITY, this.getCityByAreaId.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CITY, this.getCityByAreaId.name);
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["city.name AS name", "slug.slug AS slug"])
          .innerJoin(Area, "area", "area.city_id = city.id")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
          )
          .where("area.id = :id", { id: areaId })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.CITY_BY_AREA_ID}:${ASSISTED_KEYS.AREA_ID}:${areaId}`,
          JSON.stringify(city),
          {
            EX: EXPIRY.THIRTY_DAYS,
          }
        );
        return city;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getCityByName(name: string) {
    try {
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
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCityObjByCityIds(cityIds: number[]) {
    try {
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
    } catch (error: any) {
      handleDbException(error);
    }
  }
}
export default CityRepository;
