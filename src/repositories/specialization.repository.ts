import { getQueryManager } from "../core/dataLayes/manager";
import {
  Categorizable,
  Category,
  City,
  Doctor,
  Facility,
  Faq,
  Slug,
  Specialization,
  SpecializationOwner,
  State,
  Tag,
  Taggable,
} from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { redisClient } from "../loaders/redis";
import redis from "../plugins/redis";
import { GetSpecEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class SpecializationRepository {
  protected countryRepo = container.cradle.countryRepository;
  protected cityRepo = container.cradle.cityRepository;

  async getSpecializationById(specId: number): Promise<GetSpecEntity> {
    try {
      if (specId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SPECIALIZATION_BY_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.SPECIALIZATION, this.getSpecializationById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.SPECIALIZATION, this.getSpecializationById.name);

          const specialization = await getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select([
              "specialization.id AS id",
              "specialization.adjective AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
            )
            .where("specialization.id = :specId", { specId })
            .getRawOne();

          if (specialization)
            await redisClient.set(
              `${REDIS_KEYS.SPECIALIZATION_BY_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`,
              JSON.stringify(specialization),
              {
                EX: EXPIRY.THIRTY_DAYS,
              }
            );

          return specialization;
        }
      }

      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationLinksByLocationOfProfile(
    cityId: number,
    specIds: number[]
  ) {
    try {
      if (cityId && specIds.length > 0) {
        const country: {
          id: number;
        } | null = await this.cityRepo.getCountryByCityId(cityId);
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SPECIALIZATIONS_OF_CITY}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
        );
        if (cacheResults) {
          return JSON.parse(cacheResults);
        } else {
          if (specIds.length === 0) return [];
          let specializations: any = getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select(["specialization.name AS name", "slug.slug AS slug"])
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
            .where("doctor.city_id = :cityId", { cityId })
            .andWhere("specialization.status_id = 1")
            .andWhere("specialization.has_city_page = 1")
            .andWhere("specOwner.specialization_id IN (:...specIds)", {
              specIds,
            })
            .groupBy("specialization.name");
          if (country?.id === COUNTRY_ID.INDIA) {
            specializations = specializations.having(
              "COUNT(DISTINCT doctor.id) > 80"
            );
          } else {
            specializations = specializations.having(
              "COUNT(DISTINCT doctor.id) > 20"
            );
          }
          specializations = await specializations.limit(10).getRawMany();
          await redisClient.set(
            `${REDIS_KEYS.SPECIALIZATIONS_OF_CITY}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
            JSON.stringify(specializations),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return specializations;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationLinksByLocationByCountry(
    countryId: number,
    specIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let specializations = getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select(["specialization.name AS name", "slug.slug AS slug"])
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
          .innerJoin(State, "state", "state.id = city.state_id")
          .where("state.country_id = :countryId", { countryId })
          .andWhere("specialization.status_id = 1")
          .andWhere("specialization.has_country_page = 1")
          .andWhere("specOwner.specialization_id IN (:...specIds)", { specIds })
          .groupBy("specialization.name");
        if (countryId !== COUNTRY_ID.INDIA)
          specializations.having("COUNT(DISTINCT doctor.id) > 20");
        else {
          specializations.having("COUNT(DISTINCT doctor.id) > 2000");
        }
        const specializationsList = await specializations
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`,
          JSON.stringify(specializationsList),
          {
            EX: EXPIRY.THIRTY_DAYS,
          }
        );

        return specializationsList;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationCountryPage(specializationIds: number[]) {
    try {
      if (specializationIds.length > 0) {
        let specializations: any = [];
        for (let index = 0; index < specializationIds.length; index++) {
          const element = specializationIds[index];

          const cacheResults = await redisClient.get(
            `${REDIS_KEYS.SPECIALIZATION_BY_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${element}`
          );
          if (cacheResults) {
            specializations = [...specializations, JSON.parse(cacheResults)];
          } else {
            const specialization = await getQueryManager()
              .createQueryBuilder(Specialization, "specialization")
              .select(["slug.slug AS slug", "specialization.name AS name"])
              .innerJoin(
                Slug,
                "slug",
                "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
              )
              .where(
                "specialization.id = :element AND specialization.has_country_page = 1 AND specialization.status_id = 1",
                {
                  element,
                }
              )
              .getRawOne();
            if (specialization)
              await redisClient.set(
                `${REDIS_KEYS.SPECIALIZATION_BY_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${element}`,
                JSON.stringify(specialization),
                {
                  EX: EXPIRY.THIRTY_DAYS, //30 days
                }
              );
            specializations = [...specializations, specialization];
          }
        }
        return specializations;
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationOnlyParentCategories(
    specId: number | undefined
  ): Promise<{ id: number; name: string; slug: string }[]> {
    try {
      let categories: { id: number; name: string; slug: string }[] = [];

      if (specId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SPECIALIZATION_CATEGORIES}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.SPECIALIZATION,
            this.getSpecializationOnlyParentCategories.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SPECIALIZATION,
            this.getSpecializationOnlyParentCategories.name
          );

          const result = await getQueryManager()
            .createQueryBuilder(Categorizable, "categorizable")
            .select([
              "categorizable.category_id AS id",
              "category.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = categorizable.category_id AND slug.sluggable_type = 'Category'"
            )
            .leftJoin(
              Category,
              "category",
              "category.id = categorizable.category_id"
            )
            .where(
              "categorizable.categorizable_id = :specId AND categorizable.categorizable_type = 'Specialization'",
              { specId }
            )
            .andWhere("category.parent_id IS NULL")
            .getRawMany();

          if (result?.length > 0) categories = result;

          await redisClient.set(
            `${REDIS_KEYS.SPECIALIZATION_CATEGORIES}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`,
            JSON.stringify(categories),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return categories;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationLinksByLocationOfCountry(
    countryId: number,
    specIds: number[]
  ) {
    try {
      if (countryId && specIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`
        );
        if (cacheResults) {
          logCacheHit(
            ENTITY.DOCTOR,
            this.getSpecializationLinksByLocationOfCountry.name
          );
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.DOCTOR,
            this.getSpecializationLinksByLocationOfCountry.name
          );
          const specializations = await getQueryManager()
            .createQueryBuilder(Specialization, "specialization")
            .select(["specialization.name AS name", "slug.slug AS slug"])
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
            .innerJoin(State, "state", "state.country_id = :countryId", {
              countryId,
            })
            .andWhere("specOwner.specialization_id IN (:...specIds)", {
              specIds,
            })
            .groupBy("specialization.name")
            .having("COUNT(DISTINCT doctor.id) > 200")
            .limit(10)
            .getRawMany();
          await redisClient.set(
            `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${countryId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`,
            JSON.stringify(specializations),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return specializations;
        }
      }
      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getStatesBySpecilizationIds(
    specializationIds: number[],
    facilityType: string
  ): Promise<{ id: number; name: string; slug: string }[]> {
    try {
      let result: { id: number; name: string; slug: string }[] = [];

      if (specializationIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.STATE_BY_SPECIALIZATION_IDS}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specializationIds}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.SPECIALIZATION,
            this.getStatesBySpecilizationIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SPECIALIZATION,
            this.getStatesBySpecilizationIds.name
          );

          const states = await getQueryManager()
            .createQueryBuilder(State, "state")
            .select(["state.name AS name", "slug.slug AS slug"])
            .innerJoin(City, "city", "city.state_id = state.id")
            .innerJoin(Facility, "facility", "facility.city_id = city.id")
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility' AND specOwner.specialization_id IN (:...specializationIds)",
              { specializationIds }
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = state.id AND slug.sluggable_type = 'State'"
            )
            .where("facility.type = :facilityType", { facilityType })
            .andWhere("facility.status_id = 1")
            .andWhere("facility.country_id = 101")
            .getRawMany();

          if (states?.length > 0) result = states;

          await redis.set(
            `${REDIS_KEYS.STATE_BY_SPECIALIZATION_IDS}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specializationIds}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
  async getSpecializationsOfCityBySpecializationIds(
    cityId: number | undefined,
    specIds: number[]
  ): Promise<{ id: number; name: string; slug: string }[]> {
    try {
      if (specIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SPECIALIZATIONS_OF_CITY}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.SPECIALIZATION,
            this.getSpecializationsOfCityBySpecializationIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SPECIALIZATION,
            this.getSpecializationsOfCityBySpecializationIds.name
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
            .where("doctor.city_id = :cityId", { cityId })
            .andWhere("specOwner.specialization_id IN (:...specIds)", {
              specIds,
            })
            .groupBy("specialization.id")
            .having("COUNT(DISTINCT doctor.id) > 3")
            .limit(10)
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`,
            JSON.stringify(specializations),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return specializations;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationDoctorCountByCityId(
    specializationId: number,
    cityId: number
  ): Promise<number | undefined> {
    try {
      if (specializationId & cityId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.SPECIALIZATION_DOCTOR_COUNT}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.CATEGORY,
            this.getSpecializationDoctorCountByCityId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getSpecializationDoctorCountByCityId.name
          );

          const doctorCount = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "specOwner")
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = specOwner.specialization_owners_id"
            )
            .where(
              "specOwner.specialization_id = :specializationId AND specOwner.specialization_owners_type = 'Doctor'",
              {
                specializationId,
              }
            )
            .andWhere("doctor.city_id = :cityId AND doctor.status_id = 1", {
              cityId,
            })
            .getCount();

          if (doctorCount)
            await redis.set(
              `${REDIS_KEYS.SPECIALIZATION_DOCTOR_COUNT}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
              JSON.stringify(doctorCount),
              {
                EX: EXPIRY.SEVEN_DAYS,
              }
            );

          return doctorCount;
        }
      }

      return;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoriesBySpecializationId(
    specializationId: number
  ): Promise<{ id: number; name: string; slug: string }[] | null> {
    try {
      if (specializationId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORIES_BY_SPECIALIZATION_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.SPECIALIZATION,
            this.getCategoriesBySpecializationId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SPECIALIZATION,
            this.getCategoriesBySpecializationId.name
          );

          const category = await getQueryManager()
            .createQueryBuilder(Categorizable, "categorizable")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Category,
              "category",
              "category.id = categorizable.category_id"
            )
            .innerJoin(
              Slug,
              "slug",
              "category.id = slug.sluggable_id AND slug.sluggable_type = 'Category'"
            )
            .where(
              "categorizable.categorizable_id = :specializationId AND categorizable.categorizable_type = 'Specialization'",
              {
                specializationId,
              }
            )
            .getRawMany();

          await redis.set(
            `${REDIS_KEYS.CATEGORIES_BY_SPECIALIZATION_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`,
            JSON.stringify(category),
            {
              EX: EXPIRY.THIRTY_DAYS,
            }
          );

          return category;
        }
      }
      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getFaqsBySpecilizationId(specializationId: number): Promise<
    {
      id: number;
      question: string;
      answer: string;
    }[]
  > {
    try {
      let faqs: {
        id: number;
        question: string;
        answer: string;
      }[] = [];

      if (specializationId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.SPECIALIZATION,
            this.getFaqsBySpecilizationId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.SPECIALIZATION,
            this.getFaqsBySpecilizationId.name
          );

          faqs = await getQueryManager()
            .createQueryBuilder(Tag, "tag")
            .select([
              "faq.id AS id",
              "faq.question AS question",
              "faq.answer AS answer",
            ])
            .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
            .innerJoin(
              Faq,
              "faq",
              "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
            )
            .where(
              "tag.owner_id = :specializationId AND tag.owner_type = 'Specialization'",
              {
                specializationId,
              }
            )
            .andWhere("faq.status_id = 1")
            .orderBy("faq.updated_at", "DESC")
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}`,
            JSON.stringify(faqs),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return faqs;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }
}

export default SpecializationRepository;
