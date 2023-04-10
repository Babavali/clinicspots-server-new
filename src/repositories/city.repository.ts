import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class CityRepository {
  async getCityBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["city"])
        .innerJoin("slug.city", "city")
        .where("slug = :slug", { slug })
        .andWhere("slug.sluggable_type = 'City'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CityRepository;
