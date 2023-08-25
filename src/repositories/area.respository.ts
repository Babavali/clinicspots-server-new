import { getQueryManager } from "../core/dataLayes/manager";
import {
  Doctor,
  DoctorVisit,
  Facility,
  Specialization,
  SpecializationOwner,
} from "../entity";
import { Area } from "../entity/area.entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { GetAreaEntity, GetSpecEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { sendRedisResponse } from "../utils/index.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class AreaRepository {
  async getAreaBySlug(areaSlug: string | undefined): Promise<GetAreaEntity> {
    try {
      let result: GetAreaEntity = null;

      if (areaSlug) {
        const redisKey = `${REDIS_KEYS.AREA_BY_SLUG}:${ASSISTED_KEYS.AREA_SLUG}#${areaSlug}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getAreaBySlug.name);

          return sendRedisResponse(cacheResults);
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

          if (area) result = result;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SIXTY_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationsHavingDoctorsByAreaId(
    areaId: number | undefined,
    specIds?: number[]
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (areaId) {
        let redisKey = `${REDIS_KEYS.SPECIALIZATIONS_OF_AREA_HAVING_DOCTORS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`;

        if (specIds && specIds?.length > 0) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.AREA,
            this.getSpecializationsHavingDoctorsByAreaId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.AREA,
            this.getSpecializationsHavingDoctorsByAreaId.name
          );

          const specializations = await getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select([
              "specialization.id AS id",
              "specialization.adjective AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_id = specialization.id"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = specOwner.specialization_owners_id AND specOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
            )
            .innerJoin(DoctorVisit, "dv", "dv.doctor_id = doctor.id")
            .innerJoin(Facility, "facility", "facility.id = dv.facility_id")
            .where("facility.area_id = :areaId", { areaId })
            .andWhere("specOwner.specialization_id IN (:...specIds)", {
              specIds,
            })
            .groupBy("specialization.id")
            .having("COUNT(DISTINCT doctor.id) > 3")
            .limit(10)
            .getRawMany();

          if (specializations.length > 0) result = specializations;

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

  async getAreaById(areaId: number | undefined): Promise<GetAreaEntity> {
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
