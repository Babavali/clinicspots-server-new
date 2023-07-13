import { getQueryManager } from "../core/dataLayes/manager";
import { Specialization } from "../entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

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

      return category;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryByServiceId(serviceId: number) {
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
      let specializationIds = await getQueryManager()
        .createQueryBuilder(Categorizable, "cbl")
        .select(["cbl.categorizable_id AS specialization_id"])
        .where(
          "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
          { categoryId }
        )
        .getRawMany();
      specializationIds = specializationIds.map((obj) => {
        return obj.specialization_id;
      });
      return specializationIds;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationOfCategory(categoryId: number) {
    try {
      let Specializations = await getQueryManager()
        .createQueryBuilder(Categorizable, "cbl")
        .select(["cbl.categorizable_id AS id", "spec.name AS name"])
        .innerJoin(Specialization, "spec", "spec.id = cbl.categorizable_id")
        .where(
          "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
          { categoryId }
        )
        .getRawOne();

      return Specializations;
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
      const hubCategories = await getQueryManager()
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
        .where("category.parent_id IS NULL")
        .getRawMany();
      return hubCategories;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default CategoryRepository;
