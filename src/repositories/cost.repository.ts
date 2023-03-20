import { City, Cost, Country, Service } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";
import { container } from "../loaders/container";

class CostRepository {
  protected slugrepo = container.cradle.slugRepo;
  async getCountryCostPage(serviceSlug: string, country: string) {
    try {
      let service = await this.slugrepo.getSlugBySlug(serviceSlug);
      const cost = await getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select([
          "cost.costable_id AS idd",
          "slug.slug AS slug",
          "cost.min AS min",
          "cost.max AS max",
          "cost.avg AS avg",
        ])
        .innerJoin(
          Country,
          "country",
          "cost.location_id = country.id AND country.name = :name",
          { name: country }
        )
        .innerJoin(
          Service,
          "service",
          "cost.costable_id = service.id AND service.id = :sid",
          { sid: service?.sluggable_id }
        )
        .where("cost.location_type = 'Country'")
        .leftJoin("cost.slug", "slug", "slug.slug = :serviceSlug", {
          serviceSlug,
        })
        .getRawOne();
      return cost;
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async cityCostPage(serviceSlug: string, _country: string, city: string) {
    try {
      const cost = await getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select([
          "cost.costable_id AS idd",
          "slug.slug AS slug",
          "cost.min AS min",
          "cost.max AS max",
          "cost.avg AS avg",
        ])
        .innerJoin(
          City,
          "city",
          "cost.location_id = city.id AND city.name = :name",
          { name: city }
        )
        .where("cost.location_type = 'City'")
        .leftJoin("cost.slug", "slug", "slug.slug = :serviceSlug", {
          serviceSlug,
        })
        .getRawOne();
      return cost;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}
export default CostRepository;
