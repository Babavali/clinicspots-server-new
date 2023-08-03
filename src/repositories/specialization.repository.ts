import { getQueryManager } from "../core/dataLayes/manager";
import {
  Categorizable,
  Category,
  Doctor,
  Slug,
  Specialization,
  SpecializationOwner,
} from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { redisClient } from "../loaders/redis";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";

class SpecializationRepository {
  protected countryRepo = container.cradle.countryRepository;
  async getSpecializationById(specId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_BY_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const specialization = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
          )
          .where("specialization.id = :specId", { specId })
          .getOne();

        await redisClient.set(
          `${REDIS_KEYS.SPECIALIZATION_BY_ID}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`,
          JSON.stringify(specialization),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return specialization;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationLinksByLocationOfProfile(
    cityId: number,
    specIds: number[]
  ) {
    try {
      const country: {
        id: number;
      } = await this.countryRepo.getCountryByCityId(cityId);
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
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
          .andWhere("specOwner.specialization_id IN (:...specIds)", { specIds })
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
          `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
          JSON.stringify(specializations),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );

        return specializations;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationCountryPage(specializationIds: number[]) {
    try {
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
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationCategory(specId: number | undefined) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_CATEGORY}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const specialization = await getQueryManager()
          .createQueryBuilder(Categorizable, "categorizable")
          .select([
            "slug.slug AS slug",
            "categorizable.category_id AS id",
            "category.name AS name",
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
          .getRawOne();

        await redisClient.set(
          `${REDIS_KEYS.SPECIALIZATION_CATEGORY}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specId}`,
          JSON.stringify(specialization),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return specialization;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default SpecializationRepository;
