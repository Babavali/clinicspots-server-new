import { getQueryManager } from "../core/dataLayes/manager";
import { Specialization } from "../entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { redisClient } from "../loaders/redis";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";

class CategoryRepository {
  async getCategoryBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["category"])
        .innerJoin(Category, "category", "category.id = slug.sluggable_id")
        .where("slug = :slug", { slug })
        .andWhere("sluggable_type = 'Category'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryById(categoryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CATEGORY_OBJ}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const category = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select(["category", "slug.slug AS category_slug"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.id = :categoryId", { categoryId })
          .getRawOne();
        if (category)
          await redisClient.set(
            `${REDISKEYS.CATEGORY_OBJ}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(category),
            {
              EX: 60 * 60 * 24 * 30,
            }
          );
        return category;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryByServiceId(serviceId: number | undefined) {
    try {
      let category = await getQueryManager()
        .createQueryBuilder(Categorizable, "cbl")
        .select([
          "cbl.category_id AS category_id, slug.slug AS category_slug, category.name AS category_name",
        ])
        .leftJoin(Slug, "slug", "slug.sluggable_id = category_id")
        .innerJoin(Category, "category", "category.id = slug.sluggable_id")
        .where(
          "slug.sluggable_type = 'Category' AND category.parent_id IS NULL"
        )
        .andWhere(
          "cbl.categorizable_id = :serviceId AND cbl.categorizable_type = 'Service'",
          { serviceId }
        )
        .getRawOne();
      if (!category) {
        category = await getQueryManager()
          .createQueryBuilder(Categorizable, "cbl")
          .select([
            "cbl.category_id AS category_id, slug.slug AS category_slug, category.name AS category_name",
          ])
          .leftJoin(Slug, "slug", "slug.sluggable_id = category_id")
          .innerJoin(Category, "category", "category.id = slug.sluggable_id")
          .where("slug.sluggable_type = 'Category'")
          .andWhere(
            "cbl.categorizable_id = :serviceId AND cbl.categorizable_type = 'Service'",
            { serviceId }
          )
          .getRawOne();
      }
      return category;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryServiceIds(categoryId: number) {
    try {
      let ServiceIds = await getQueryManager()
        .createQueryBuilder(Categorizable, "cbl")
        .select(["cbl.categorizable_id AS service_id"])
        .where(
          "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Service'",
          { categoryId }
        )
        .getRawMany();
      ServiceIds = ServiceIds.map((obj) => {
        return obj.service_id;
      });
      return ServiceIds;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategorySpecializationIds(categoryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CATEGORY_SPECIALIZATION_IDS}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let SpecializationIds: {
          specialization_id: number;
        }[] = await getQueryManager()
          .createQueryBuilder(Categorizable, "cbl")
          .select(["cbl.categorizable_id AS specialization_id"])
          .where(
            "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
            { categoryId }
          )
          .getRawMany();
        let specIds: number[] = [];
        specIds = SpecializationIds.map((obj) => {
          return obj.specialization_id;
        });
        await redisClient.set(
          `${REDISKEYS.CATEGORY_SPECIALIZATION_IDS}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(specIds),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return specIds;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationOfCategory(categoryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.SPECIALIZATION_OF_CATEGORY}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let Specializations:
          | {
              id: number;
              name: string;
            }
          | undefined = await getQueryManager()
          .createQueryBuilder(Categorizable, "cbl")
          .select([
            "cbl.categorizable_id AS id",
            "spec.name AS name",
            "slug.slug AS slug",
          ])
          .innerJoin(Specialization, "spec", "spec.id = cbl.categorizable_id")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_type = 'Specialization' AND slug.sluggable_id = spec.id"
          )
          .where(
            "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
            { categoryId }
          )
          .getRawOne();
        await redisClient.set(
          `${REDISKEYS.SPECIALIZATION_OF_CATEGORY}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(Specializations),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return Specializations;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getParentCategoryId(categoryId: number, categoryName: string) {
    try {
      const parentId = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select([
          "category.name AS name",
          "slug.slug AS slug",
          "category.facility_listing_type AS facility_listing_type",
        ])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
        )
        .where("category.id = :childId", {
          childId: categoryId,
        })
        .andWhere("category.name != :name", {
          name: categoryName,
        })
        .getRawOne();
      return parentId;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getChildCategoryIds(categoryId: number) {
    try {
      const childCategoryIds = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select([
          "category.name AS name",
          "slug.slug AS slug",
          "category.facility_listing_type AS facility_listing_type",
        ])

        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
        )
        .where("category.parent_id = :parentId", {
          parentId: categoryId,
        })
        .limit(3)
        .getRawMany();
      return childCategoryIds;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getHubCategories() {
    try {
      const cacheResults = await redisClient.get(`${REDISKEYS.HUB_CATEGORIES}`);
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const hubCategories = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select([
            "category.id AS id",
            "category.name AS name",
            "slug.slug AS slug",
            "category.facility_listing_type AS facility_listing_type",
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.parent_id IS NULL")
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.CATEGORY_OBJ}`,
          JSON.stringify(hubCategories),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );

        return hubCategories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoriesByCategoryIds(categoryIds: string[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CATEGORIES_BY_CATEGORY_IDS}:${ASSISTEDKEYSENUM.CATEGORY_IDS}#${categoryIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const categories = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select(["category", "slug"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.id IN (:...categoryIds)", {
            categoryIds,
          })
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.CATEGORIES_BY_CATEGORY_IDS}:${ASSISTEDKEYSENUM.CATEGORY_IDS}#${categoryIds}`,
          JSON.stringify(categories),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return categories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getChildCategories(categoryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CHILD_CATEGORIES}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const childCategories = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select([
            "category.id AS id",
            "category.name AS name",
            "slug.slug AS slug",
            "category.facility_listing_type AS facility_listing_type",
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.parent_id = :categoryId", { categoryId })
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.CHILD_CATEGORIES}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(childCategories),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return childCategories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryByCategoryIds(categoryIds: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CATEGORY_OBJ}:${ASSISTEDKEYSENUM.CATEGORY_IDS}#${categoryIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const categories = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select([
            "category.id AS id",
            "category.name AS name",
            "slug.slug AS slug",
            "category.facility_listing_type AS facility_listing_type",
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.parent_id IS NULL")
          .andWhere("category.id IN (:...categoryIds)", { categoryIds })
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.CATEGORY_OBJ}:${ASSISTEDKEYSENUM.CATEGORY_IDS}#${categoryIds}`,
          JSON.stringify(categories),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );

        return categories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default CategoryRepository;
