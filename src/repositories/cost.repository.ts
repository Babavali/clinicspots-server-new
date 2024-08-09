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
import { Media, Page, Slug } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { container } from "../loaders/container";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import {
  GetCategoryEntity,
  GetCountryEntity,
  GetSlugEntity,
} from "../types/GetEntity.type";
import { CostTranslation } from "../entity/costTranslation";
import { freegetQueryManager } from "../core/dataLayes/freemanager";

class CostRepository {
  protected slugRepo = container.cradle.slugRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected utilityService = container.cradle.utilityService;

  async getCostFromServiceIds(serviceIds: number[]) {
    try {
      if (serviceIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COST_BY_SERVICE_IDS}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getCostFromServiceIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getCostFromServiceIds.name);
          if (serviceIds.length > 0) {
            const costPages = await getQueryManager()
              .createQueryBuilder(Cost, "cost")
              .select(["cost_page_id", "avg", "page.url", "service.name"])
              .where("cost.costable_id IN (:...serviceIds)", { serviceIds })
              .andWhere("costable_type = 'Service'")
              .andWhere("location_type = 'Country' and location_id = 101")
              .innerJoin(Page, "page", "page.id = cost.cost_page_id")
              .innerJoin(Service, "service", "service.id = cost.costable_id")
              .limit(10)
              .getRawMany();
            await redisClient.set(
              `${REDIS_KEYS.COST_BY_SERVICE_IDS}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`,
              JSON.stringify(costPages),
              {
                EX: EXPIRY.SEVEN_DAYS,
              }
            );
            return costPages;
          }
          return [];
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async costCategoryListingPage(
    category: GetCategoryEntity,
    country: GetCountryEntity
  ) {
    try {
      if (category?.id && country?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COST_CATEGORY_LISTING}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country?.id}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.costCategoryListingPage.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.costCategoryListingPage.name);
          let allCostPages: {
            id: number;
            meta_data: any;
            url: string;
            title: string;
            service: any;
          }[];
          let cityIds;
          if (country.slug === "united-arab-emirates") {
            cityIds = await this.locationRepo.getCityIdsByCountryId(country.id);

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
            allCostPages.forEach((obj) =>
              this.utilityService.parseJSONFields(obj)
            );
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

            allCostPages.forEach((obj) =>
              this.utilityService.parseJSONFields(obj)
            );
          }
          allCostPages.forEach((page) =>
            this.utilityService.parseJSONFields(page)
          );
          let costCategoryPages: any[] = [];

          for (let costPage of allCostPages) {
            if (
              category &&
              costPage?.meta_data?.category?.id === category.id &&
              costPage?.meta_data?.path_params?.country_id === country.id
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
                      location: country.id,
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

          if (costCategoryPages.length > 0) {
            await redisClient.set(
              `${REDIS_KEYS.COST_CATEGORY_LISTING}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country?.id}`,
              JSON.stringify(costCategoryPages),
              {
                EX: EXPIRY.SEVEN_DAYS,
              }
            );
          }
          return costCategoryPages;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServiceCities(
    service: { id: number; name: string; slug: string },
    country: { id: number; name: string; slug: string }
  ) {
    try {
      if (service.id && country.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.SERVICE_CITIES}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getCountryCategoryIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getCountryCategoryIds.name);
          const serviceCities: {
            id: number;
            name: string;
            slug: string;
          }[] = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
            .innerJoin(City, "city", "city.id = cost.location_id")
            .innerJoin(
              State,
              "state",
              "state.country_id = :countryId AND city.state_id = state.id",
              { countryId: country.id }
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'City' AND slug.sluggable_id = city.id"
            )
            .where(
              "cost.costable_id = :serviceId AND cost.costable_type = 'Service' AND cost.location_type = 'City'",
              { serviceId: service.id }
            )
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.SERVICE_CITIES}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`,
            JSON.stringify(serviceCities),
            {
              EX: EXPIRY.TWO_DAYS,
            }
          );

          return serviceCities;
        }
      }
      return [];
    } catch (error) {
      throw error;
    }
  }

  async getCountryCategoryIds(countryId: number | undefined) {
    try {
      if (countryId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COUTNRY_CATEGORY_IDS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getCountryCategoryIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getCountryCategoryIds.name);
          const costPages: {
            id: number;
            meta_data: any;
            url: string;
            title: string;
          }[] = await getQueryManager()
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

          costPages.forEach((obj) => this.utilityService.parseJSONFields(obj));
          if (costPages.length === 0) {
            return [];
          }
          costPages.forEach((page) =>
            this.utilityService.parseJSONFields(page)
          );
          await redisClient.set(
            `${REDIS_KEYS.COUTNRY_CATEGORY_IDS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`,
            JSON.stringify(costPages),
            {
              EX: EXPIRY.TWO_DAYS,
            }
          );

          return costPages;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCostCategoryListingRelatedQuestions(category: GetCategoryEntity) {
    try {
      if (category?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
        );
        if (cacheResults) {
          logCacheHit(
            ENTITY.COST,
            this.getCostCategoryListingRelatedQuestions.name
          );
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COST,
            this.getCostCategoryListingRelatedQuestions.name
          );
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
          if (category.slug) {
            questionQuery = questionQuery.innerJoin(
              QuestionCategory,
              "qc",
              "qc.category_id = :categoryId AND qc.question_id = question.id",
              { categoryId: category.id }
            );
          }
          const questions = await questionQuery.getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
            JSON.stringify(questions),
            {
              EX: EXPIRY.TWO_DAYS,
            }
          );
          return questions;
        }
      }
      return [];
    } catch (error: any) {
      throw error;
    }
  }

  async getCostCountryListingPage(slugs: GetSlugEntity) {
    try {
      if (slugs?.slug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.COST_COUNTRY_LISTING_PAGE}:${ASSISTED_KEYS.COUNTRY_SLUG}#${slugs?.slug}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getCostCountryListingPage.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getCostCountryListingPage.name);
          let costPages: {
            id: number;
            meta_data: any;
            url: string;
            title: string;
          }[];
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
          costPages.forEach((obj) => this.utilityService.parseJSONFields(obj));

          if (costPages.length === 0) {
            return [];
          }
          costPages.forEach((page) =>
            this.utilityService.parseJSONFields(page)
          );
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

          const result: any = [];
          const country: string = slugs?.slug;
          for (let i = 0; i < categories.length; i++) {
            let section: {
              category: {
                name: string;
                url: string;
              };
              services: {
                name: string;
                url: string;
              }[];
            } = {
              category: {
                name: "",
                url: "",
              },
              services: [],
            };

            section.category.name = categories[i].category_name;
            section.category.url = `/cost-list/${categories[i].slug_slug}/${country}`;
            for (let j = 0; j < costPages.length; j++) {
              if (slugs.sluggable_id !== COUNTRY_ID.UNITED_ARAB_EMIRATES) {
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
                    name: service?.name,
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
            `${REDIS_KEYS.COST_COUNTRY_LISTING_PAGE}:${ASSISTED_KEYS.COUNTRY_SLUG}#${slugs?.slug}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.TWO_DAYS,
            }
          );

          return result;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCostPageByLocationIdAndCategoryId(
    categoryId: number,
    {
      countryId,
      cityId,
    }: {
      countryId?: number;
      cityId?: number;
    }
  ): Promise<{ url: string; avg: number }[]> {
    let result: { url: string; avg: number }[] = [];

    let locationId: number | null = null;

    if (categoryId) {
      let costQB = getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select("cost_page_id", "avg")
        .where("cost.costable_id = :id", {
          id: categoryId,
        })
        .andWhere('costable_type = "Service"');
      if (countryId) {
        costQB.andWhere('location_type = "Country"');
        locationId = countryId;
      } else if (cityId) {
        costQB.andWhere('location_type = "City"');
        locationId = cityId;
      }

      if (locationId) {
        const costPages = await costQB
          .andWhere("location_id = :locationId", {
            locationId,
          })
          .getRawMany();

        for (let index = 0; index < costPages.length; index++) {
          const costPage = costPages[index];
          const customPage = await getQueryManager()
            .createQueryBuilder(Page, "page")
            .where("page.id = :pageId", { pageId: costPage.cost_page_id })
            .getRawOne();

          result.push({ url: customPage?.url, avg: costPage?.avg });
        }
      }
    }

    return result;
  }
  async getCountryCostPage(
    serviceId: number | undefined,
    countryId: number | undefined
  ): Promise<{
    id: number;
    slug: string;
    min: string;
    max: string;
    avg: string;
  } | null> {
    try {
      let result: {
        id: number;
        slug: string;
        min: string;
        max: string;
        avg: string;
      } | null = null;

      if (serviceId && countryId) {
        const redisKey = `${REDIS_KEYS.COUNTRY_COST_PAGE}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getCountryCostPage.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getCountryCostPage.name);

          const cost = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select([
              "cost.costable_id AS id",
              "slug.slug AS slug",
              "cost.min AS min",
              "cost.max AS max",
              "cost.avg AS avg",
            ])
            .innerJoin(
              Country,
              "country",
              "cost.location_type = 'Country' AND cost.location_id = country.id AND cost.costable_type = 'Service'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = cost.costable_id AND slug.sluggable_type = 'Service'"
            )
            .where("cost.location_id = :countryId", {
              countryId,
            })
            .andWhere("cost.costable_id = :serviceId", { serviceId })
            .getRawOne();

          if (cost) result = cost;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.TWO_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getTopCitiesCost(
    countryId: number | undefined,
    serviceId: number | undefined
  ): Promise<
    {
      name: string;
      min: number;
      max: number;
      avg: number;
      city_slug: string;
      page_id: number;
    }[]
  > {
    try {
      if (countryId && serviceId) {
        const redisKey = `${REDIS_KEYS.TOP_CITIES_COST}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getTopCitiesCost.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getTopCitiesCost.name);

          const topCitiesCost = await getQueryManager()
            .createQueryBuilder(Cost, "cost")
            .select([
              "city.name AS name",
              "cost.min AS min",
              "cost.max AS max",
              "cost.avg AS avg",
              "slug.slug AS city_slug",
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
              { countryId }
            )
            .where(
              "cost.costable_id = :serviceId AND cost.costable_type = 'Service'",
              {
                serviceId,
              }
            )
            .andWhere("cost.location_type = 'City'")
            .getRawMany();

          await redisClient.set(redisKey, JSON.stringify(topCitiesCost), {
            EX: EXPIRY.SEVEN_DAYS,
          });

          return topCitiesCost;
        }
      }

      return [];
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async cityCostPage(
    serviceSlug: string,
    citySlug: string
  ): Promise<{
    id: number;
    slug: string;
    min: string;
    max: string;
    avg: string;
  } | null> {
    try {
      if (serviceSlug && citySlug) {
        const redisKey = `${REDIS_KEYS.CITY_COST_PAGE}:${ASSISTED_KEYS.SERVICE_SLUG}#${serviceSlug}:${ASSISTED_KEYS.CITY_SLUG}#${citySlug}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.cityCostPage.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.cityCostPage.name);

          const city = await this.slugRepo.getEntityBySlug(citySlug);
          const serviceSluggable = await this.slugRepo.getEntityBySlug(
            serviceSlug
          );

          if (serviceSluggable && city) {
            const cost = await getQueryManager()
              .createQueryBuilder(Cost, "cost")
              .select([
                "cost.costable_id AS id",
                "slug.slug AS slug",
                "cost.min AS min",
                "cost.max AS max",
                "cost.avg AS avg",
              ])
              .innerJoin(
                City,
                "city",
                "cost.location_id = city.id AND city.id = :cityId",
                { cityId: city.sluggable_id }
              )
              .leftJoin(Slug, "slug", "slug.slug = :serviceSlug", {
                serviceSlug,
              })
              .where("cost.location_type = 'City'")
              .andWhere("cost.costable_type = 'Service'")
              .andWhere("cost.costable_id = :serviceId", {
                serviceId: serviceSluggable.sluggable_id,
              })
              .getRawOne();

            await redisClient.set(redisKey, JSON.stringify(cost), {
              EX: EXPIRY.TWO_DAYS,
            });

            return cost;
          }

          return null;
        }
      }

      return null;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getTranslatedCostPageById(
    costPageId: number | undefined,
    lang_code: string
  ): Promise<CostTranslation | null> {
    try {
      let result: CostTranslation | null = null;

      if (costPageId && lang_code) {
        const redisKey = `${REDIS_KEYS.TRANSLATED_COST_PAGE}:${ASSISTED_KEYS.COST_ID}#${costPageId}:${ASSISTED_KEYS.LANG_CODE}#${lang_code}`;
        const cacheResults = await redisClient.get(redisKey);
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getTranslatedCostPageById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getTranslatedCostPageById.name);
          const translatedCostPage = await freegetQueryManager()
            .createQueryBuilder(CostTranslation, "costTranslation")
            .select([
              "costTranslation.id AS id",
              "costTranslation.translation AS translation",
            ])
            .where(
              "costTranslation.translatable_type = 'Cost' AND costTranslation.translatable_id = :costPageId",
              { costPageId }
            )
            .andWhere("costTranslation.language_code = :langCode", {
              langCode: lang_code,
            })
            .getRawOne();
          this.utilityService.parseJSONFields(translatedCostPage);

          if (translatedCostPage?.id) {
            result = translatedCostPage;
            await redisClient.set(
              redisKey,
              JSON.stringify(translatedCostPage),
              {
                EX: EXPIRY.ONE_DAY,
              }
            );
          }
        }
      }
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }
}
export default CostRepository;
