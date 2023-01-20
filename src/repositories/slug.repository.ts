import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
class SlugRepository {
  async getSlugsBySlugs(slugs: { [key: string]: string }) {
    try {
      const SLUGS = await getQueryManager()
        .createQueryBuilder(Slug, "slugs")
        .select("slugs")
        .where("slug IN (:slugs)", { slugs: Object.values(slugs) })
        .orderBy("slugs.sluggable_type", "DESC")
        .getMany();

      return SLUGS;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfCategory(categoryId: number) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slugs")
        .where("slugs.sluggable_type = 'Category'")
        .andWhere("slugs.sluggable_id = :categoryId", { categoryId })
        .getOne();

      return SLUG;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfCity(cityId: number) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slugs")
        .where("slugs.sluggable_type = 'City'")
        .andWhere("slugs.sluggable_id = :cityId", { cityId })
        .getOne();

      return SLUG;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfState(stateId: number) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slugs")
        .where("slugs.sluggable_type = 'State'")
        .andWhere("slugs.sluggable_id = :stateId", { stateId })
        .getOne();

      return SLUG;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfCountry(countryId: number) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slugs")
        .where("slugs.sluggable_type = 'Country'")
        .andWhere("slugs.sluggable_id = :countryId", { countryId })
        .getOne();

      return SLUG;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }

  async getSlugOfArea(areaId: number) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slugs")
        .where("slugs.sluggable_type = 'Area'")
        .andWhere("slugs.sluggable_id = :areaId", { areaId })
        .getOne();

      return SLUG;
    } catch (err: any) {
      throw new DbException({ message: err?.message });
    }
  }
}

export default SlugRepository;
