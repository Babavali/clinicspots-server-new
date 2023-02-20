// import { container } from "../loaders/container";
import { Category, Cost, Page, Service, Slug } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";
import { container } from "../loaders/container";

class CostRepository {
  protected slugRepo = container.cradle.slugRepo;

  async getCostCountryListingPage(slugs: Slug) {
    try {
      const costPages = await getQueryManager()
        .createQueryBuilder(Page, "page")
        .select([
          "page.id AS id",
          "page.meta_data AS meta_data",
          "page.url AS url",
          "page.title AS title",
        ])
        .where("page.type = 'custom_cost_page' AND page.is_active = 1")
        .getRawMany();

      let categoriesOfCostPages: string[] = [];
      for (const costPage of costPages) {
        if (costPage?.meta_data?.category?.id)
          categoriesOfCostPages.push(costPage?.meta_data?.category?.id);
      }
      //remove duplicates from array of category ids
      categoriesOfCostPages = [...new Set(categoriesOfCostPages)];
      const categories = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select(["category", "slug"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
        )
        .where("category.id IN (:...categoriesOfCostPages)", {
          categoriesOfCostPages,
        })
        .getRawMany();

      let result: any = [];
      const country: string = slugs?.slug;
      for (let i = 0; i < categories.length; i++) {
        let section: any = {
          category: {
            name: "",
            url: "",
          },
          services: [],
        };
        section.category.name = categories[i].category_name;
        section.category.url = `/cost-list/${categories[i].slug_slug}/${country}`;
        for (let j = 0; j < costPages.length; j++) {
          if (
            costPages[j].meta_data.category.id === categories[i].category_id &&
            costPages[j].meta_data.path_params.country_id ===
              slugs.sluggable_id &&
            !costPages[j].meta_data.path_params.city_id
          ) {
            const service = await getQueryManager()
              .createQueryBuilder(Service, "service")
              .select(["service.name AS name"])
              .where("service.id = :serviceId", {
                serviceId: costPages[j].meta_data.path_params.service_id,
              })
              .getRawOne();

            section.services.push({
              name: service.name,
              url: costPages[j].url,
            });
          }
        }
        if (section.services.length > 0) result.push(section);
      }

      return result;
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async getCountryCostPage(serviceSlug: string, _country: string) {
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

  async cityCostPage(serviceSlug: string, _country: string, _city: string) {
    try {
      const cost = await getQueryManager()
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

      return cost;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}
export default CostRepository;
