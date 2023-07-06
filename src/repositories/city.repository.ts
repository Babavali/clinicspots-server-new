import { getQueryManager } from "../core/dataLayes/manager";
import { City } from "../entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";

class CityRepository {
  async getCityBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["city"])
        .innerJoin("slug.city", "city")
        .where("slug = :slug", { slug })
        .andWhere("slug.sluggable_type = 'City'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCityById(cityId: number) {
    try {
      const city = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["name"])
        .where("city.id = :id", { id: cityId })
        .getRawOne();
      return city;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getCityByName(name: string) {
    try {
      return getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["city.id AS id", "city.name AS name"])
        .where("city.name = :name", {
          name,
        })
        .getRawOne();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCityObjByCityIds(cityIds: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CITIES_BY_CITY_IDS}:${ASSISTEDKEYSENUM.CITY_IDS}#${cityIds}`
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
          `${REDISKEYS.CITIES_BY_CITY_IDS}:${ASSISTEDKEYSENUM.CITY_IDS}#${cityIds}`,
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
