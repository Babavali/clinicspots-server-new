import { City, Cost, Country, Service } from "../entity";
// import { container } from "../loaders/container";
import { Category, Media, Page, Slug } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";
import { container } from "../loaders/container";
import { redisClient } from "../loaders/redis";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";

class CostRepository {
  protected slugRepo = container.cradle.slugRepo;
  protected locationRepo = container.cradle.locationRepo;

  async getCostFromServiceIds(serviceIds: number[]) {
    try {
      if (serviceIds.length > 0)
        return getQueryManager()
          .createQueryBuilder(Cost, "cost")
          .select(["cost_page_id", "avg", "page.url", "service.name"])
          .where("cost.costable_id IN (:...serviceIds)", { serviceIds })
          .andWhere("costable_type = 'Service'")
          .andWhere("location_type = 'Country' and location_id = 101")
          .innerJoin(Page, "page", "page.id = cost.cost_page_id")
          .innerJoin(Service, "service", "service.id = cost.costable_id")
          .limit(10)
          .getRawMany();
      return [];
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async costCategoryListingPage(category: Slug, country: Slug, _city: Slug) {
    try {
      let allCostPages;
      let cityIds;
      if (country.slug === "united-arab-emirates") {
        cityIds = await this.locationRepo.getCityIdsByCountryId(
          country.sluggable_id
        );

        allCostPages = await getQueryManager()
          .createQueryBuilder(Page, "page")
          .select([
            "page.id AS id",
            "page.meta_data AS meta_data",
            "page.url AS url",
            "page.title AS title",
          ])
          .innerJoin(Cost, "cost", "cost.cost_page_id = page.id")
          .where("page.type = 'custom_cost_page' AND page.is_active = 1")
          .andWhere(
            "cost.location_type = 'City' AND cost.location_id IN (:...locId)",
            { locId: cityIds }
          )
          .getRawMany();
      } else {
        allCostPages = await getQueryManager()
          .createQueryBuilder(Page, "page")
          .select([
            "page.id AS id",
            "page.meta_data AS meta_data",
            "page.url AS url",
            "page.title AS title",
          ])
          .innerJoin(Cost, "cost", "cost.cost_page_id = page.id")
          .where("page.type = 'custom_cost_page' AND page.is_active = 1")
          .andWhere("cost.location_type = 'Country'")
          .getRawMany();
      }
      let costCategoryPages: any[] = [];

      for (let costPage of allCostPages) {
        if (
          costPage?.meta_data?.category?.id === category.sluggable_id &&
          costPage?.meta_data?.path_params?.country_id === country.sluggable_id
        ) {
          if (country.slug === "united-arab-emirates") {
            const service = await getQueryManager()
              .createQueryBuilder(Service, "service")
              .select([
                "service.id AS service_id",
                "service.name AS service_name",
                "service.description AS service_description",
                "cost.id",
                "cost.costable_id",
                "cost.costable_type",
                "cost.location_id",
                "cost.location_type",
                "media.name AS media_name",
                "cost.min",
                "cost.max",
                "cost.avg",
              ])
              .leftJoin(
                Cost,
                "cost",
                "cost.costable_id = service.id AND cost.costable_type = 'Service'"
              )
              .leftJoin(
                Media,
                "media",
                "media.entity_id = service.id AND media.entity_type = 'Service' AND media.purpose = 'service_icon'"
              )
              .where("service.id = :serviceId", {
                serviceId: costPage.meta_data.path_params.service_id,
              })
              .andWhere(
                "cost.location_id IN (:...location) AND cost.location_type = 'City'",
                {
                  location: cityIds,
                }
              )
              .getRawOne();

            if (service) {
              costPage.service = service;
              costCategoryPages.push(costPage);
            }
          } else {
            const service = await getQueryManager()
              .createQueryBuilder(Service, "service")
              .select([
                "service.id AS service_id",
                "service.name AS service_name",
                "service.description AS service_description",
                "cost.id",
                "cost.costable_id",
                "cost.costable_type",
                "cost.location_id",
                "cost.location_type",
                "media.name AS media_name",
                "cost.min",
                "cost.max",
                "cost.avg",
              ])
              .leftJoin(
                Cost,
                "cost",
                "cost.costable_id = service.id AND cost.costable_type = 'Service'"
              )
              .leftJoin(
                Media,
                "media",
                "media.entity_id = service.id AND media.entity_type = 'Service' AND media.purpose = 'service_icon'"
              )
              .where("service.id = :serviceId", {
                serviceId: costPage.meta_data.path_params.service_id,
              })
              .andWhere(
                "cost.location_id = :location AND cost.location_type = 'Country'",
                {
                  location: country.sluggable_id,
                }
              )
              .getRawOne();

            if (service) {
              costPage.service = service;
              costCategoryPages.push(costPage);
            }
          }
        }
      }
      return costCategoryPages;
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async getCostCountryListingPage(slugs: Slug) {
    try {
      let costPages;
      if (slugs.slug === "united-arab-emirates") {
        const cityIds = await this.locationRepo.getCityIdsByCountryId(
          slugs.sluggable_id
        );

        costPages = await getQueryManager()
          .createQueryBuilder(Page, "page")
          .select([
            "page.id AS id",
            "page.meta_data AS meta_data",
            "page.url AS url",
            "page.title AS title",
          ])
          .innerJoin(Cost, "cost", "cost.cost_page_id = page.id")
          .where("page.type = 'custom_cost_page' AND page.is_active = 1")
          .andWhere(
            "cost.location_type = 'City' AND cost.location_id IN (:...locId)",
            { locId: cityIds }
          )
          .getRawMany();
      } else {
        costPages = await getQueryManager()
          .createQueryBuilder(Page, "page")
          .select([
            "page.id AS id",
            "page.meta_data AS meta_data",
            "page.url AS url",
            "page.title AS title",
          ])
          .innerJoin(Cost, "cost", "cost.cost_page_id = page.id")
          .where("page.type = 'custom_cost_page' AND page.is_active = 1")
          .andWhere(
            "cost.location_type = 'Country' AND cost.location_id =:locId",
            { locId: slugs.sluggable_id }
          )
          .getRawMany();
      }
      if (costPages.length === 0) {
        return [];
      }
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
          if (slugs.sluggable_id !== 229) {
            if (
              costPages[j].meta_data.category.id ===
                categories[i].category_id &&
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
          } else {
            if (
              costPages[j].meta_data.category.id ===
                categories[i].category_id &&
              costPages[j].meta_data.path_params.country_id ===
                slugs.sluggable_id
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

  async getCountryCategoryIds(countryId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.COUTNRY_CATEGORY_IDS}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${countryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let costPages: Page[] = await getQueryManager()
          .createQueryBuilder(Page, "page")
          .select([
            "page.id AS id",
            "page.meta_data AS meta_data",
            "page.url AS url",
            "page.title AS title",
          ])
          .innerJoin(Cost, "cost", "cost.cost_page_id = page.id")
          .where("page.type = 'custom_cost_page' AND page.is_active = 1")
          .andWhere(
            "cost.location_type = 'Country' AND cost.location_id =:locId",
            { locId: countryId }
          )
          .getRawMany();
        if (costPages.length === 0) {
          return [];
        }

        await redisClient.set(
          `${REDISKEYS.COUTNRY_CATEGORY_IDS}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${countryId}`,
          JSON.stringify(costPages),
          {
            EX: 60 * 60 * 24 * 3,
          }
        );

        return costPages;
      }
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async getCountryCostPage(serviceSlug: string, country: string) {
    try {
      let service = await this.slugRepo.getSlugBySlug(serviceSlug);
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
      const citySlugObj = await this.slugRepo.getSlugBySlug(city);
      const serviceSlugObj = await this.slugRepo.getSlugBySlug(serviceSlug);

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
          "cost.location_id = city.id AND city.id = :cityId",
          { cityId: citySlugObj?.sluggable_id }
        )
        .leftJoin(Slug, "slug", "slug.slug = :serviceSlug", {
          serviceSlug,
        })
        .where("cost.location_type = 'City'")
        .andWhere("cost.costable_type = 'Service'")
        .andWhere("cost.costable_id = :serviceId", {
          serviceId: serviceSlugObj?.sluggable_id,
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
