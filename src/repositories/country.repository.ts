import { getQueryManager } from "../core/dataLayes/manager";
import { City, Country } from "../entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class CountryRepository {
  async getCountryBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["country"])
        .innerJoin("slug.country", "country")
        .where("slug = :slug", { slug })
        .andWhere("slug.sluggable_type = 'Country'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryByCity(cityId: number) {
    try {
      const COUNTRY = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["country", "state"])
        .innerJoin("city.state", "state")
        .innerJoin(Country, "country", "country.id = state.country_id")
        .where("city.id = :cityId", { cityId })
        .getRawOne();

      return COUNTRY;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryByCode(code: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select([
          "country.id AS id",
          "country.name AS name",
          "country.phonecode AS phonecode",
        ])
        .where("country.code = :code", {
          code,
        })
        .getRawOne();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CountryRepository;
