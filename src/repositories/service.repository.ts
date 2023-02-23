import { getQueryManager } from "../core/dataLayes/manager";
import { Categorizable, Category, Service, Slug } from "../entity";

class ServiceRepository {
  async getService(serviceId: number) {
    const service = await getQueryManager()
      .createQueryBuilder(Service, "service")
      .where("service.id = :serviceId", { serviceId })
      .getRawOne();

    return service;
  }
  async getServiceCategory(serId: number) {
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
      .leftJoin(Category, "category", "category.id = categorizable.category_id")
      .where(
        "categorizable.categorizable_id = :serId AND categorizable.categorizable_type = 'Service'",
        { serId }
      )
      .getRawOne();

    return service;
  }
}

export default ServiceRepository;
