import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { GetAreaEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class AreaRepository {
  async getAreaBySlug(
    areaSlug: string | undefined
  ): Promise<GetAreaEntity | null> {
    try {
      if (areaSlug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.AREA_BY_SLUG}:${ASSISTED_KEYS.AREA_SLUG}#${areaSlug}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getAreaBySlug.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getAreaBySlug.name);

          const area = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select([
              "area.id AS id",
              "area.name AS name",
              "area.city_id AS city_id",
              "area.metadata AS meta_data",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "area.id = slug.sluggable_id AND sluggable_type = 'Area'"
            )
            .where("slug = :areaSlug", { areaSlug })
            .getRawOne();

          await redisClient.set(
            `${REDIS_KEYS.AREA_OBJ}:${ASSISTED_KEYS.AREA_SLUG}#${areaSlug}`,
            JSON.stringify(area),
            {
              EX: EXPIRY.SIXTY_DAYS,
            }
          );

          return area;
        }
      }

      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getNearByAreaIds(areaId: number) {
    try {
      let nearByAreaIds: number[] = [];

      if (areaId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getNearByAreaIds.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getNearByAreaIds.name);

          const area = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select(["area.metadata AS metadata"])
            .where("id = :areaId", { areaId })
            .getRawOne();

          if (area?.metadata) {
            nearByAreaIds = area.metadata?.nearby_localities?.map(
              (obj: { id: number }) => {
                return obj.id;
              }
            );

            nearByAreaIds = nearByAreaIds?.filter((e) => e !== areaId);

            await redisClient.set(
              `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`,
              JSON.stringify(nearByAreaIds),
              {
                EX: EXPIRY.THIRTY_DAYS,
              }
            );
          }
        }

        return nearByAreaIds;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAreaById(
    areaId: number | undefined
  ): Promise<{ id: number; name: string; slug: string } | null> {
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

          const area = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select(["area.id AS id", "area.name AS name", "slug.slug AS slug"])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
            )
            .where("area.id = :areaId", { areaId })
            .getRawOne();

          if (area)
            await redisClient.set(
              `${REDIS_KEYS.AREA_BY_ID}:${ASSISTED_KEYS.AREA_ID}#${areaId}`,
              JSON.stringify(area),
              {
                EX: EXPIRY.THIRTY_DAYS, //30 days
              }
            );

          return area;
        }
      }

      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
}

export default AreaRepository;
