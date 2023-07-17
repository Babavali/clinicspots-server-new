import {
  Answer,
  Category,
  City,
  Cost,
  Country,
  Doctor,
  Question,
  QuestionCategory,
  Service,
  State,
} from "../entity";
// import { container } from "../loaders/container";
import { Media, Page, Slug } from "../entity";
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
      const cacheResults = await redisClient.get(
        `${REDISKEYS.COST_CATEGORY_LISTING}:${ASSISTEDKEYSENUM.CATEGORY_ID}:${category?.sluggable_id}:${ASSISTEDKEYSENUM.COUNTRY_ID}:${country?.sluggable_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
            costPage?.meta_data?.path_params?.country_id ===
              country.sluggable_id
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
        await redisClient.set(
          `${REDISKEYS.COST_CATEGORY_LISTING}:${ASSISTEDKEYSENUM.CATEGORY_ID}:${category?.sluggable_id}:${ASSISTEDKEYSENUM.COUNTRY_ID}:${country?.sluggable_id}`,
          JSON.stringify(costCategoryPages),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return costCategoryPages;
      }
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

  async getCostCategoryListingRelatedQuestions(
    category: { category_id: any; category_name: string },
    categorySlug: { slug: any }
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.RELATED_QUESTIONS}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${category?.category_id}:${ASSISTEDKEYSENUM.CATEGORY_NAME}:${category?.category_name}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let questionQuery = getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS body",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "slug.slug AS slug",
            "doctor.first_name AS first_name",
            "doctor.last_name AS last_name",
            "docSlug.slug AS docSlug",
            "doctor.title_name AS title_name",
            "answer.body AS answer_body",
            "answer.author_type AS answer_author_type",
            "answer.author_id AS answer_author_id",
            "docSlug.slug AS docSlug",
            "media.name AS media_name",
          ])
          .addSelect(
            "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1)",
            "answers_count"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            Answer,
            "answer",
            `question.id = answer.question_id 
        AND answer.author_type = 'Doctor' 
        AND answer.status_id = 1`
          )
          .leftJoin(Doctor, "doctor", "doctor.id = answer.author_id")
          .leftJoin(
            Slug,
            "docSlug",
            "docSlug.sluggable_id = doctor.id AND docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .where("question.status_id = 1")
          .orderBy("question.created_at", "DESC");
        // .limit(5);
        if (category && categorySlug) {
          questionQuery = questionQuery.innerJoin(
            QuestionCategory,
            "qc",
            "qc.category_id = :categoryId AND qc.question_id = question.id",
            { categoryId: category.category_id }
          );
        }
        let questions = await questionQuery.getRawMany();

        await redisClient.set(
          `${REDISKEYS.RELATED_QUESTIONS}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${category?.category_id}:${ASSISTEDKEYSENUM.CATEGORY_NAME}:${category?.category_name}`,
          JSON.stringify(questions),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return questions;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getCostCountryListingPage(slugs: Slug) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.COST_COUNTRY_LISTING_PAGE}:${ASSISTEDKEYSENUM.COUNTRY_SLUG}#${slugs?.slug}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
        await redisClient.set(
          `${REDISKEYS.COST_COUNTRY_LISTING_PAGE}:${ASSISTEDKEYSENUM.COUNTRY_SLUG}#${slugs?.slug}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 3,
          }
        );

        return result;
      }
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
      const cacheResults = await redisClient.get(
        `${REDISKEYS.COUNTRY_COST_PAGE}:${ASSISTEDKEYSENUM.SERVICE_SLUG}:${serviceSlug}:${ASSISTEDKEYSENUM.COUNTRY_SLUG}:${country}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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

        await redisClient.set(
          `${REDISKEYS.COUNTRY_COST_PAGE}:${ASSISTEDKEYSENUM.SERVICE_SLUG}:${serviceSlug}:${ASSISTEDKEYSENUM.COUNTRY_SLUG}:${country}`,
          JSON.stringify(cost),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return cost;
      }
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }

  async getTopCitiesCost(
    countryData: { country_id: number },
    service: { sluggable_id: number }
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.TOP_CITIES_COST}:${ASSISTEDKEYSENUM.SERVICE_ID}:${service.sluggable_id}:${ASSISTEDKEYSENUM.COUNTRY_ID}:${countryData.country_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const topcost = await getQueryManager()
          .createQueryBuilder(Cost, "cost")
          .select([
            "city.name AS name",
            "cost.min AS min",
            "cost.max AS max",
            "cost.avg AS avg",
            "slug.slug AS citySlug",
            "cost.cost_page_id AS page_id",
          ])
          .innerJoin(City, "city", "city.id = cost.location_id")
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_type ='City' AND slug.sluggable_id = cost.location_id"
          )
          .innerJoin(
            State,
            "state",
            "state.id = city.state_id AND state.country_id = :countryId",
            { countryId: countryData?.country_id }
          )
          .where(
            "cost.costable_id = :serviceId AND cost.costable_type = 'Service'",
            {
              serviceId: service?.sluggable_id,
            }
          )
          .andWhere("cost.location_type = 'City'")
          .getRawMany();

        await redisClient.set(
          `${REDISKEYS.TOP_CITIES_COST}:${ASSISTEDKEYSENUM.SERVICE_ID}:${service.sluggable_id}:${ASSISTEDKEYSENUM.COUNTRY_ID}:${countryData.country_id}`,
          JSON.stringify(topcost),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return topcost;
      }
    } catch (error) {
      throw error;
    }
  }

  async cityCostPage(serviceSlug: string, _country: string, city: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CITY_COST_PAGE}:${ASSISTEDKEYSENUM.SERVICE_SLUG}:${serviceSlug}:${ASSISTEDKEYSENUM.CITY_SLUG}:${city}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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

        await redisClient.set(
          `${REDISKEYS.CITY_COST_PAGE}:${ASSISTEDKEYSENUM.SERVICE_SLUG}:${serviceSlug}:${ASSISTEDKEYSENUM.CITY_SLUG}:${city}`,
          JSON.stringify(cost),
          {
            EX: 60 * 60 * 24 * 3,
          }
        );
        return cost;
      }
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}
export default CostRepository;
