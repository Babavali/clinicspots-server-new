import { getQueryManager } from "../core/dataLayes/manager";
import { City, Country, Slug, State } from "../entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";

class LocationRepository {
  async getCityIdsByCountryId(countryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITIES_BY_COUNTRY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const cities = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select("city.id AS id")
          .innerJoin(State, "state")
          .where("city.state_id = state.id AND state.country_id = :countryId", {
            countryId,
          })
          .getRawMany();
        let ids: number[] = [];
        cities.forEach((city) => {
          ids.push(city.id);
        });

        await redisClient.set(
          `${REDIS_KEYS.CITIES_BY_COUNTRY_ID}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`,
          JSON.stringify(ids),
          {
            EX: EXPIRY.FOURTEEN_DAYS, // 15 days
          }
        );
        return ids;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryIdFromCityId(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const country = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select("state.country_id AS id")
          .innerJoin(State, "state")
          .where("city.state_id = state.id AND city.id = :cityId", {
            cityId,
          })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_BY_CITY_ID}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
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

  async getCountryIdFromStateId(stateId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_STATE_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const country = await getQueryManager()
          .createQueryBuilder(State, "state")
          .select("state.country_id AS id")
          .where("state.id = :stateId", {
            stateId,
          })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_BY_STATE_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`,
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

  async getCountryObjFromStateId(stateId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_OBJ_BY_STATE_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const country = await getQueryManager()
          .createQueryBuilder(State, "state")
          .select([
            "country.id AS id",
            "slug.slug AS slug",
            "country.name AS name",
          ])
          .innerJoin(Country, "country", "country.id = state.country_id")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
          )
          .where("state.id = :stateId", {
            stateId,
          })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_OBJ_BY_STATE_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`,
          JSON.stringify(country),
          {
            EX: EXPIRY.THIRTY_DAYS,
          }
        );
        return country;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCityObjFromCityId(cityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.CITY_OBJ}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const city = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["city", "slug.slug AS slug", "state", "country"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
          )
          .innerJoin(State, "state", "state.id = city.state_id")
          .innerJoin(Country, "country", "country.id = state.country_id")
          .where("city.id = :cityId", {
            cityId,
          })
          .getRawOne();
        await redisClient.set(
          `${REDIS_KEYS.CITY_OBJ}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
          JSON.stringify(city),
          {
            EX: EXPIRY.THIRTY_DAYS,
          }
        );
        return city;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default LocationRepository;
