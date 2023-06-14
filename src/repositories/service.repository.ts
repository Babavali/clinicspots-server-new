import { getQueryManager } from "../core/dataLayes/manager";
import { Service } from "../entity/service.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";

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

  async getServiceCountryPage(serviceIds: number[]) {
    try {
      return getQueryManager()
        .createQueryBuilder(Service, "service")
        .select(["slug.slug AS slug", "service.name AS name"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
        )
        .where(
          "service.id IN (:...serviceIds) AND service.has_country_page = 1 AND service.status_id = 1",
          { serviceIds }
        )
        .getRawMany();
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

  async searchServices(keyword: string) {
    try {
      const service = await getQueryManager()
        .createQueryBuilder(Service, "service")
        .select(["service.id AS id", "service.name AS name"])
        .where("service.name LIKE :keyword", { keyword: `%${keyword}%` })
        .getRawMany();
      console.log(service);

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
          "slug.slug AS slug",
          "categorizable.category_id AS category_id",
          "category.name AS category_name",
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
