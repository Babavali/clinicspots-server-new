import { getQueryManager } from "../core/dataLayes/manager";
import { Area, City } from "../entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import {
  ASSISTED_KEYS_ENUM,
  REDIS_KEYS,
} from "../utils/enums/redisQueryParameters.enum";

class CityRepository {
  async getCityBySlug(slug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SLUG}:${ASSISTED_KEYS_ENUM.CITY_SLUG}:${slug}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slug")
          .select(["city"])
          .innerJoin("slug.city", "city")
          .where("slug = :slug", { slug })
          .andWhere("slug.sluggable_type = 'City'")
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.SLUG}:${ASSISTED_KEYS_ENUM.CITY_SLUG}:${slug}`,
          JSON.stringify(SLUG),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return SLUG;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCityById(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITY_BY_ID}:${ASSISTED_KEYS_ENUM.CITY_ID}:${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["name"])
          .where("city.id = :id", { id: cityId })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.CITY_BY_ID}:${ASSISTED_KEYS_ENUM.CITY_ID}:${cityId}`,
          JSON.stringify(city),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return city;
      }
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getCityByAreaId(cityId: number | undefined) {
    try {
      const city = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["area", "city", "slug"])
        .innerJoin(Area, "area", "area.city_id = city.id")
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
        )
        .where("area.id = :id", { id: cityId })
        .getRawOne();
      return city;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getCityByName(name: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITY_BY_NAME}:${ASSISTED_KEYS_ENUM.CITY_SLUG}:${name}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["city.id AS id", "city.name AS name"])
          .where("city.name = :name", {
            name,
          })
          .getRawOne();
        if (city)
          await redisClient.set(
            `${REDIS_KEYS.CITY_BY_NAME}:${ASSISTED_KEYS_ENUM.CITY_SLUG}:${name}`,
            JSON.stringify(city),
            {
              EX: 60 * 60 * 24 * 30,
            }
          );
        return city;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCityObjByCityIds(cityIds: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITIES_BY_CITY_IDS}:${ASSISTED_KEYS_ENUM.CITY_IDS}#${cityIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
          `${REDIS_KEYS.CITIES_BY_CITY_IDS}:${ASSISTED_KEYS_ENUM.CITY_IDS}#${cityIds}`,
          JSON.stringify(citiesArr),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return citiesArr;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CityRepository;
