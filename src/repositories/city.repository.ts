import { getQueryManager } from "../core/dataLayes/manager";
import { City } from "../entity/city.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class CityRepository {
  async getCityBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["city"])
        .innerJoin(City, "city", "city.id = slug.sluggable_id")
        .where("slug = :slug", { slug })
        .andWhere("sluggable_type = 'City'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CityRepository;
