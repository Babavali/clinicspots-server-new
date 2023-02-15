import { getQueryManager } from "../core/dataLayes/manager";
import { Service } from "../entity/service.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";

class ServiceRepository {
  async getServiceBySlug(slug: string) {
    try {
      const SLUG = await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select(["service"])
        .innerJoin(Service, "service", "service.id = slug.sluggable_id")
        .where("slug = :slug", { slug })
        .andWhere("sluggable_type = 'Service'")
        .getRawOne();
      return SLUG;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}
export default ServiceRepository;
