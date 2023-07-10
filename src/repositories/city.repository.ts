import { getQueryManager } from "../core/dataLayes/manager";
import { Area, City } from "../entity";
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

  async getCityById(cityId: number) {
    try {
      const city = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["name"])
        .where("city.id = :id", { id: cityId })
        .getRawOne();
      return city;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getCityByAreaId(cityId: number | undefined) {
    try {
      const city = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["area", "city", "slug"])
        .innerJoin(Area, "area", "area.city_id = city.id")
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
        )
        .where("area.id = :id", { id: cityId })
        .getRawOne();
      return city;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getCityByName(name: string) {
    try {
      return getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["city.id AS id", "city.name AS name"])
        .where("city.name = :name", {
          name,
        })
        .getRawOne();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default CityRepository;
