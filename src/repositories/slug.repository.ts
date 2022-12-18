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
  async getSlugOfCity(cityId: number) {
    // console.log(cityId);

    const SLUGS = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'City'")
      .andWhere("slugs.sluggable_id = :cityId", { cityId })
      .getOne();

    return SLUGS;
  }
  async getSlugOfState(stateId: number) {
    const SLUGS = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'State'")
      .andWhere("slugs.sluggable_id = :stateId", { stateId })
      .getOne();

    return SLUGS;
  }
  async getSlugOfCountry(countryId: number) {
    const SLUGS = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'Country'")
      .andWhere("slugs.sluggable_id = :countryId", { countryId })
      .getOne();

    return SLUGS;
  }
  async getSlugOfArea(areaId: number) {
    const SLUGS = await getQueryManager()
      .createQueryBuilder(Slug, "slugs")
      .where("slugs.sluggable_type = 'Area'")
      .andWhere("slugs.sluggable_id = :areaId", { areaId })
      .getOne();

    return SLUGS;
  }
}

export default SlugRepository;
