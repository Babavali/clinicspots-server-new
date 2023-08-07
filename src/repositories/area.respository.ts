import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class AreaRepository {
  async getAreaBySlug(areaSlug: string) {
    try {
      if (areaSlug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.AREA_OBJ}:${ASSISTED_KEYS.AREA_SLUG}#${areaSlug}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getAreaBySlug.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getAreaBySlug.name);
          const area = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .innerJoinAndSelect(Slug, "slug", "area.id = slug.sluggable_id")
            .where("slug = :areaSlug AND sluggable_type = 'Area'", { areaSlug })
            .getOne();
          await redisClient.set(
            `${REDIS_KEYS.AREA_OBJ}:${ASSISTED_KEYS.AREA_SLUG}#${areaSlug}`,
            JSON.stringify(area),
            {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            }
          );
          return area;
        }
      }
      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async nearByAreaIds(areaId: number) {
    try {
      if (areaId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.nearByAreaIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.nearByAreaIds.name);
          let metadata = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select(["area.metadata"])
            .where("id = :areaId", { areaId })
            .getRawOne();

          if (metadata?.area_metadata) {
            let nearByAreaIds = metadata?.area_metadata?.nearby_localities?.map(
              (obj: { id: number }) => {
                return obj.id;
              }
            );

            nearByAreaIds = nearByAreaIds.filter((e) => e !== areaId);

            nearByAreaIds.push(areaId);
            await redisClient.set(
              `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`,
              JSON.stringify(nearByAreaIds),
              {
                EX: EXPIRY.THIRTY_DAYS, //30 days
              }
            );
            return nearByAreaIds;
          }
        }
        return [];
      }
      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAreaById(areaId: number) {
    try {
      if (areaId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.AREA_BY_ID}:${ASSISTED_KEYS.AREA_ID}#${areaId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getAreaById.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getAreaById.name);
          const areaName = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select([
              "area.name AS name",
              "citySlug.slug AS city_slug",
              "slug.slug AS area_slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
            )
            .innerJoin(
              Slug,
              "citySlug",
              "citySlug.sluggable_id = area.city_id AND citySlug.sluggable_type = 'City'"
            )
            .where("area.id = :areaId", { areaId })
            .getRawOne();

          await redisClient.set(
            `${REDIS_KEYS.AREA_BY_ID}:${ASSISTED_KEYS.AREA_ID}#${areaId}`,
            JSON.stringify(areaName),
            {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            }
          );
          return areaName;
        }
      }
      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default AreaRepository;
