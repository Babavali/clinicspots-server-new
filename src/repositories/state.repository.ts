import { getQueryManager } from "../core/dataLayes/manager";
import { Country, Slug, State } from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { GetCountryEntity, GetStateEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { sendRedisResponse } from "../utils/index.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class StateRepository {
  async getStateById(stateId: number): Promise<GetStateEntity> {
    try {
      let result: GetStateEntity = null;

      if (stateId) {
        const redisKey = `${REDIS_KEYS.STATE_BY_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.STATE, this.getStateById.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.STATE, this.getStateById.name);

          const state = await getQueryManager()
            .createQueryBuilder(State, "state")
            .select([
              "state.id AS id",
              "state.name AS name",
              "state.country_id AS country_id",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = state.id AND slug.sluggable_type = 'State'"
            )
            .where("state.id = :stateId", { stateId })
            .getRawOne();

          if (state) result = state;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCountryByStateId(
    stateId: number | undefined
  ): Promise<GetCountryEntity> {
    try {
      let result: GetCountryEntity = null;

      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COUNTRY_BY_STATE_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.STATE, this.getCountryByStateId.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.STATE, this.getCountryByStateId.name);

        const country = await getQueryManager()
          .createQueryBuilder(State, "state")
          .select([
            "country.id AS id",
            "country.name AS name",
            "country.code AS code",
            "country.phonecode AS phonecode",
            "slug.slug AS slug",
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

        if (country) result = country;

        await redisClient.set(
          `${REDIS_KEYS.COUNTRY_BY_STATE_ID}:${ASSISTED_KEYS.STATE_ID}#${stateId}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
}

export default StateRepository;
