import { getQueryManager } from "../core/dataLayes/manager";
import { Country } from "../entity/country.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class CountryRepository {
  async getCountryBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["country"])
        .innerJoin(Country, "country", "country.id = slug.sluggable_id")
        .where("slug = :slug", { slug })
        .andWhere("sluggable_type = 'Country'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CountryRepository;
