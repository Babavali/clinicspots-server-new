import { getQueryManager } from "../core/dataLayes/manager";
import { Category } from "../entity/category.entity";
import { Slug } from "../entity/slug.entity";

class SlugRepository {
  async getSlugsBySlugs(slugs: { [key: string]: string }) {
    const SLUGS = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .select("slugs")
      .where("slug IN (:slugs)", { slugs: Object.values(slugs) })
      .orderBy("slugs.sluggable_type", "DESC")
      .getMany();

    return SLUGS;
  }
  async getSlugOfCategory(categoryId: number) {
    // console.log(category.category_id);

    const SLUGS = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'Category'")
      .andWhere("slugs.sluggable_id = :categoryId", { categoryId })
      .getOne();

    return SLUGS;
  }
}

export default SlugRepository;
