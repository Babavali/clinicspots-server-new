import { getQueryManager } from "../core/dataLayes/manager";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import {
  ASSISTED_KEYS_ENUM,
  REDIS_KEYS,
} from "../utils/enums/redisQueryParameters.enum";

class AreaRepository {
  async getAreaBySlug(areaSlug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.AREA_OBJ}:${ASSISTED_KEYS_ENUM.AREA_SLUG}#${areaSlug}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const area = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .innerJoinAndSelect(Slug, "slug", "area.id = slug.sluggable_id")
          .where("slug = :areaSlug AND sluggable_type = 'Area'", { areaSlug })
          .getOne();
        await redisClient.set(
          `${REDIS_KEYS.AREA_OBJ}:${ASSISTED_KEYS_ENUM.AREA_SLUG}#${areaSlug}`,
          JSON.stringify(area),
          {
            EX: 30 * (60 * 60 * 24), //30 days
          }
        );
        return area;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async nearByAreaIds(areaId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS_ENUM.AREA_ID}#${areaId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
            `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS_ENUM.AREA_ID}#${areaId}`,
            JSON.stringify(nearByAreaIds),
            {
              EX: 30 * (60 * 60 * 24), //30 days
            }
          );
          return nearByAreaIds;
        }
      }
      return [];
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAreaById(areaId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.AREA_BY_ID}:${ASSISTED_KEYS_ENUM.AREA_ID}#${areaId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const areaName = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .where("id = :areaId", { areaId })
          .getOne();
        await redisClient.set(
          `${REDIS_KEYS.AREA_BY_ID}:${ASSISTED_KEYS_ENUM.AREA_ID}#${areaId}`,
          JSON.stringify(areaName),
          {
            EX: 30 * (60 * 60 * 24), //30 days
          }
        );
        return areaName;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAreaObjFromId(areaId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.AREA_OBJ_BY_ID}:${ASSISTED_KEYS_ENUM.AREA_ID}#${areaId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const areaName = await getQueryManager()
          .createQueryBuilder(Area, "area")
          .select([
            "area.name AS name",
            "slug.slug AS area_slug",
            "citySlug.slug AS city_slug",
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
          `${REDIS_KEYS.AREA_OBJ_BY_ID}:${ASSISTED_KEYS_ENUM.AREA_ID}#${areaId}`,
          JSON.stringify(areaName),
          {
            EX: 30 * (60 * 60 * 24), //30 days
          }
        );
        return areaName;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default AreaRepository;
