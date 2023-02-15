// import { container } from "../loaders/container";
import { Cost } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";

class CostRepository {
  async getCountryCostPage(serviceSlug: string, _country: string) {
    try {
      const COST = await getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select([
          "cost.costable_id AS idd",
          "slug.slug AS slug",
          "cost.min as min",
          "cost.max as max",
          "cost.avg as avg",
        ])
        .leftJoin("cost.slug", "slug", "slug.slug = :serviceSlug", {
          serviceSlug,
        })

        .getRawOne();

      return COST;
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async cityCostPage(serviceSlug: string, _country: string, _city: string) {
    try {
      const COST = await getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select([
          "cost.costable_id AS idd",
          "slug.slug AS slug",
          "cost.min as min",
          "cost.max as max",
          "cost.avg as avg",
        ])
        .leftJoin("cost.slug", "slug", "slug.slug = :serviceSlug", {
          serviceSlug,
        })
        .getRawOne();

      return COST;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}
export default CostRepository;
