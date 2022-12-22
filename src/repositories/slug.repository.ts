import { getQueryManager } from "../core/dataLayes/manager";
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
    const SLUG = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'Category'")
      .andWhere("slugs.sluggable_id = :categoryId", { categoryId })
      .getOne();

    return SLUG;
  }

  async getSlugOfCity(cityId: number) {
    const SLUG = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'City'")
      .andWhere("slugs.sluggable_id = :cityId", { cityId })
      .getOne();

    return SLUG;
  }

  async getSlugOfState(stateId: number) {
    const SLUG = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'State'")
      .andWhere("slugs.sluggable_id = :stateId", { stateId })
      .getOne();

    return SLUG;
  }

  async getSlugOfCountry(countryId: number) {
    const SLUG = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'Country'")
      .andWhere("slugs.sluggable_id = :countryId", { countryId })
      .getOne();

    return SLUG;
  }

  async getSlugOfArea(areaId: number) {
    const SLUG = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'Area'")
      .andWhere("slugs.sluggable_id = :areaId", { areaId })
      .getOne();

    return SLUG;
  }
}

export default SlugRepository;
