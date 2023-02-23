import { getQueryManager } from "../core/dataLayes/manager";
import { Categorizable, Category, Slug, Specialization } from "../entity";

class SpecializationRepository {
  async getSpecialization(specId: number) {
    const specialization = await getQueryManager()
      .createQueryBuilder(Specialization, "specialization")
      .where("specialization.id = :specId", { specId })
      .getRawOne();

    return specialization;
  }

  async getSpecializationCategory(specId: number) {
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
      .leftJoin(Category, "category", "category.id = categorizable.category_id")
      .where(
        "categorizable.categorizable_id = :specId AND categorizable.categorizable_type = 'Specialization'",
        { specId }
      )
      .getRawOne();

    return specialization;
  }
}

export default SpecializationRepository;
