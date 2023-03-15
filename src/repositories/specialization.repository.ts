import { getQueryManager } from "../core/dataLayes/manager";
import { Categorizable, Category, Slug, Specialization } from "../entity";
import DbException from "../exceptions/Db.exception";

class SpecializationRepository {
  async getSpecializationById(specId: number) {
    try {
      const specialization = await getQueryManager()
        .createQueryBuilder(Specialization, "specialization")
        .where("specialization.id = :specId", { specId })
        .getOne();

      return specialization;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationCategory(specId: number) {
    try {
      const specialization = await getQueryManager()
        .createQueryBuilder(Categorizable, "categorizable")
        .select([
          "slug.slug as slug",
          "categorizable.category_id as category_id",
          "category.name as category_name",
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
      console.log(specialization);

      return specialization;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default SpecializationRepository;
