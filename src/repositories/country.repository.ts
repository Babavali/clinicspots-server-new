import { getQueryManager } from "../core/dataLayes/manager";
import { City, Country, State } from "../entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";

class CountryRepository {
  async getCountryBySlug(slug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.COUNTRY_BY_SLUG}:${ASSISTEDKEYSENUM.COUNTRY_SLUG}:${slug}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Slug, "slug")
          .select(["country"])
          .innerJoin("slug.country", "country")
          .where("slug = :slug", { slug })
          .andWhere("slug.sluggable_type = 'Country'")
          .getRawOne();
        await redisClient.set(
          `${REDISKEYS.COUNTRY_BY_SLUG}:${ASSISTEDKEYSENUM.COUNTRY_SLUG}${slug}`,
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

  async getCountryById(id: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.COUNTRY_BY_ID}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const SLUG = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select([
            "country.name AS name",
            "slug.slug AS slug",
            "country.id AS id",
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_type = 'Country' AND slug.sluggable_id = country.id"
          )
          .where("country.id = :id", { id })
          .getRawOne();
        await redisClient.set(
          `${REDISKEYS.COUNTRY_BY_ID}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${id}`,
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

  async getCountryByCityId(cityId: number) {
    try {
      const country = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select([
          "country.id AS country_id",
          "slug.slug AS country_slug",
          "citySlug.slug AS city_slug",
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
      return country;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryIdByCode(code: string) {
    try {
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
      return result;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryNameById(id: number) {
    try {
      const countryName = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select(["name"])
        .where("country.id = :id", { id })
        .getRawOne();
      return countryName;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CountryRepository;
