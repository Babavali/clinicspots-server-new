import { getQueryManager } from "../core/dataLayes/manager";
import { Categorizable, Category, Slug, Specialization } from "../entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";

class SpecializationRepository {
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
      throw new DbException({ message: error?.message });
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
      throw new DbException({ message: error?.message });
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
            "categorizable.category_id AS category_id",
            "category.name AS category_name",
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
      throw new DbException({ message: error?.message });
    }
  }
}

export default SpecializationRepository;
