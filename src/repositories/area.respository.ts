import { getQueryManager } from "../core/dataLayes/manager";
import {
  City,
  Doctor,
  DoctorVisit,
  Facility,
  ServiceProvider,
  Specialization,
  SpecializationOwner,
  State,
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
              "area.id = slug.sluggable_id AND slug.sluggable_type = 'Area'"
            )
            .where("slug.slug = :areaSlug", { areaSlug })
            .getRawOne();

          this.parseJSONFields(area);

          if (area) {
            result = area;
          }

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

  async getSpecializationsHavingDoctorsByAreaId(
    areaId: number | undefined,
    specIds?: number[] | null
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

          let firstLevelAreaIds = await this.getNearByAreaIds(areaId);
          let areaIds: number[] = [];
          if (firstLevelAreaIds) areaIds = [...firstLevelAreaIds];

          if (firstLevelAreaIds?.length > 0) {
            for (let i = 0; i < firstLevelAreaIds.length; i++) {
              let secondLevelAreaIds = await this.getNearByAreaIds(
                firstLevelAreaIds[i]
              );
              areaIds = [...areaIds, ...secondLevelAreaIds];
            }
          }

          if (areaIds.length > 0) {
            let specializationsQB = getQueryManager()
              .createQueryBuilder(Specialization, "specialization")
              .select([
                "specialization.id AS id",
                "specialization.adjective AS name",
                "slug.slug AS slug",
                "COUNT(DISTINCT doctor.id)",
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
              .where("facility.area_id IN (:...areaIds)", { areaIds });

            if (specIds) {
              specializationsQB = specializationsQB.andWhere(
                "specOwner.specialization_id IN (:...specIds)",
                {
                  specIds,
                }
              );
            }

            const specializations = await specializationsQB
              .groupBy("specialization.id")
              .andWhere("doctor.status_id = 1")
              .having("COUNT(DISTINCT doctor.id) > 3")
              .limit(10)
              .getRawMany();

            if (specializations.length > 0) result = specializations;
          }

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

  async getTopSpecializationsHavingDoctorsByAreaId(
    areaId: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (areaId) {
        const redisKey = `${REDIS_KEYS.TOP_SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.AREA,
            this.getTopSpecializationsHavingDoctorsByAreaId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.AREA,
            this.getTopSpecializationsHavingDoctorsByAreaId.name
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
            .innerJoin(City, "city", "city.id = doctor.city_id")
            .innerJoin(Area, "area", "area.city_id = city.id")
            .where("area.id = :areaId", { areaId })
            .andWhere("specialization.is_top_specialization = 1")
            .andWhere("specialization.has_area_page = 1")
            .andWhere("specialization.status_id = 1")
            .andWhere("doctor.status_id = 1")
            .groupBy("specOwner.specialization_id")
            .addGroupBy("specialization.id")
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

  async getNearByAreaIds(areaId: number | undefined | null): Promise<number[]> {
    try {
      let nearByAreaIds: number[] = [];

      if (areaId) {
        const redisKey = `${REDIS_KEYS.NEARBY_AREA_IDS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`;
        const cacheResults = await redisClient.get(redisKey);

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

          this.parseJSONFields(area);

          if (area?.metadata) {
            nearByAreaIds = area.metadata?.nearby_localities?.map(
              (obj: { id: number }) => {
                return obj.id;
              }
            );

            nearByAreaIds = nearByAreaIds?.filter((e) => e !== areaId);
            if (nearByAreaIds && nearByAreaIds.length > 0)
              await redisClient.set(redisKey, JSON.stringify(nearByAreaIds), {
                EX: EXPIRY.FOURTEEN_DAYS,
              });
          }
        }
      }

      return nearByAreaIds;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getNearByAreas(
    areaId: number | undefined | null
  ): Promise<GetAreaEntity[]> {
    try {
      let areaArray: GetAreaEntity[] = [];

      if (areaId) {
        const redisKey = `${REDIS_KEYS.NEARBY_AREA}:${ASSISTED_KEYS.AREA_ID}#${areaId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getNearByAreaIds.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getNearByAreaIds.name);

          let area = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select(["area.metadata AS metadata"])

            .where("area.id = :areaId", { areaId })
            .getRawOne();

          this.parseJSONFields(area);

          if (area?.metadata) {
            let nearByAreaIds: number[] = [];

            nearByAreaIds = area.metadata?.nearby_localities?.map(
              (obj: { id: number }) => {
                return obj.id;
              }
            );

            nearByAreaIds = nearByAreaIds?.filter((e) => e !== areaId);
            if (nearByAreaIds?.length > 0)
              areaArray = await getQueryManager()
                .createQueryBuilder(Area, "area")
                .select([
                  "area.id AS id",
                  "area.name AS name",
                  "slug.slug AS slug",
                ])
                .innerJoin(
                  Slug,
                  "slug",
                  "slug.sluggable_type = 'Area' AND slug.sluggable_id = area.id"
                )
                .where("area.id IN (:...areaIds)", { areaIds: nearByAreaIds })
                .groupBy("area.id")
                .getRawMany();

            await redisClient.set(redisKey, JSON.stringify(areaArray), {
              EX: EXPIRY.FOURTEEN_DAYS,
            });
          }
        }
      }

      return areaArray;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getNearByAreasHavingDoctorsByAreaId(
    areaId: number | undefined,
    serviceId?: number | undefined | null,
    specializationId?: number | undefined
  ): Promise<GetAreaEntity[]> {
    try {
      let result: GetAreaEntity[] = [];

      if (areaId) {
        let redisKey = `${REDIS_KEYS.NEARBY_AREA_IDS_HAVING_DOCTORS}:${ASSISTED_KEYS.AREA_ID}#${areaId}`;

        if (serviceId) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`;
        } else if (specializationId) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.AREA,
            this.getNearByAreasHavingDoctorsByAreaId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.AREA,
            this.getNearByAreasHavingDoctorsByAreaId.name
          );

          const nearByAreaIds = await this.getNearByAreaIds(areaId);

          let areasQB = getQueryManager()
            .createQueryBuilder(Area, "area")
            .select([
              "area.id AS id",
              "area.name AS name",
              "area.city_id AS city_id",
              "area.metadata AS meta_data",
              "slug.slug AS slug",
            ])
            .innerJoin(Doctor, "doc", "doc.city_id = area.city_id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Area' AND slug.sluggable_id = area.id"
            )
            .where("area.id IN (:...nearByAreaIds)", { nearByAreaIds });

          if (serviceId) {
            areasQB = areasQB.innerJoin(
              ServiceProvider,
              "sp",
              "sp.service_providers_id = doc.id AND sp.service_providers_type = 'Doctor' AND sp.service_id = :serviceId",
              { serviceId }
            );
          } else if (specializationId) {
            areasQB = areasQB.innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_id = doc.id AND specOwner.specialization_owners_type = 'Doctor' AND specOwner.specialization_id = :specializationId",
              { specializationId }
            );
          }

          const areas = await areasQB
            .groupBy("area.id")
            .having("COUNT(DISTINCT doc.id) > 3")
            .getRawMany();

          areas.forEach((obj) => this.parseJSONFields(obj));

          if (areas.length > 0) result = areas;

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

  parseJSONFields(obj) {
    for (const key in obj) {
      if (typeof obj[key] === "string") {
        try {
          obj[key] = JSON.parse(obj[key]);
        } catch (error) {
          // Do nothing if parsing fails
        }
      }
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
                EX: EXPIRY.FOURTEEN_DAYS, //30 days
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

  async searchAreas(keyword: string) {
    try {
      if (keyword) {
        const redisKey = `${REDIS_KEYS.SEARCH_AREAS}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchAreas.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchAreas.name);
          const area = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select([
              "slug.id AS slug_id",
              "area.id AS id",
              "area.name AS name",
              "slug.slug AS slug",
              "city.name AS city_name",
              "city_slug.slug AS city_slug",
              "state.name AS state_name",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
            )
            .innerJoin(City, "city", "city.id = area.city_id")
            .innerJoin(
              Slug,
              "city_slug",
              "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'"
            )
            .innerJoin(State, "state", "state.id = city.state_id")
            .where("area.name LIKE :keyword", { keyword: `${keyword}%` })
            .orderBy("area.name", "ASC")
            .getRawMany();
          if (area)
            await redisClient.set(redisKey, JSON.stringify(area), {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            });

          return area;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async searchExactAreaByNameAndCity(keyword: string, city?: string) {
    try {
      if (keyword) {
        let redisKey = `${REDIS_KEYS.SEARCH_EXACT_AREA_BY_CITY}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        if (city) redisKey += `:${ASSISTED_KEYS.CITY_NAME}#${city}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchExactAreaByNameAndCity.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchExactAreaByNameAndCity.name);
          let qb: any = getQueryManager()
            .createQueryBuilder(Area, "area")
            .select([
              "area.id AS id",
              "area.name AS name",
              "slug.slug AS slug",
              "city.name AS city_name",
              "city_slug.slug AS city_slug",
              "state.name AS state_name",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = area.id AND slug.sluggable_type = 'Area'"
            )
            .innerJoin(City, "city", "city.id = area.city_id")
            .innerJoin(
              Slug,
              "city_slug",
              "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'"
            )
            .innerJoin(State, "state", "state.id = city.state_id")
            .where("area.name LIKE :area_name", { area_name: `${keyword}%` });
          if (city)
            qb = qb
              .andWhere("city.name LIKE :city_name", { city_name: `%${city}%` })
              .orderBy("area.name", "ASC")
              .getRawMany();
          const result = await qb;

          if (result)
            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            });

          return result;
        }
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }
}

export default AreaRepository;
