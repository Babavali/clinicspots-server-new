import { getQueryManager } from "../core/dataLayes/manager";
import { Categorizable, Category, Service, Slug } from "../entity";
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

  async getServiceById(serviceId: number) {
    try {
      const service = await getQueryManager()
        .createQueryBuilder(Service, "service")
        .where("service.id = :serviceId", { serviceId })
        .getOne();
      return service;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
  async getServiceCategory(serId: number) {
    try {
      const service = await getQueryManager()
        .createQueryBuilder(Categorizable, "categorizable")
        .select([
          "slug.slug as slug",
          "categorizable.category_id as category_id",
          "category.name as category_name",
        ])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = categorizable.category_id AND slug.sluggable_type = 'Category'"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = categorizable.category_id"
        )
        .where(
          "categorizable.categorizable_id = :serId AND categorizable.categorizable_type = 'Service'",
          { serId }
        )
        .andWhere("category.parent_id IS NULL")
        .getRawOne();

      return service;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default ServiceRepository;
