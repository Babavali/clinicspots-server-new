import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Answer,
  Blog,
  CategoryFaq,
  Doctor,
  Facility,
  Faq,
  Media,
  Page,
  PatientStory,
  Question,
  QuestionCategory,
  Service,
  Specialization,
  SpecializationOwner,
} from "../entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import { Slug } from "../entity/slug.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import redis from "../plugins/redis";
import { getImageUrl } from "../services/image.service";
import {
  GetBlogEntity,
  GetCategoryEntity,
  GetPatientStoryEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { sendRedisResponse } from "../utils/index.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { GetBlogListingEntity } from "../types/GetEntity.type";

class CategoryRepository {
  async getCategoryBySlug(categorySlug: string): Promise<GetCategoryEntity> {
    try {
      if (categorySlug) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.CATEGORY_SLUG}#${categorySlug}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryById.name);

          const result = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "category.id AS id",
              "category.name AS name",
              "category.facility_listing_type AS facility_listing_type",
              "slug.slug AS slug",
              "category.parent_id AS parent_id",
            ])
            .innerJoin(Category, "category", "category.id = slug.sluggable_id")
            .where("slug = :categorySlug", { categorySlug })
            .andWhere("sluggable_type = 'Category'")
            .getRawOne();

          await redis.set(
            `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.CATEGORY_SLUG}#${categorySlug}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return result;
        }
      }

      return null;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCategoryRelatedQuestions(catId: number | undefined): Promise<
    {
      id: number;
      title: string;
      body: string;
      patient_age: number;
      patient_gender: string;
      slug: string;
      first_name: string;
      updated_at: string;
      last_name: string;
      docSlug: string;
      title_name: string;
      answer_body: string;
      answer_author_type: string;
      answer_author_id: number;
      media_name: string;
    }[]
  > {
    try {
      let result: {
        id: number;
        title: string;
        body: string;
        patient_age: number;
        patient_gender: string;
        slug: string;
        first_name: string;
        updated_at: string;
        last_name: string;
        docSlug: string;
        title_name: string;
        answer_body: string;
        answer_author_type: string;
        answer_author_id: number;
        media_name: string;
      }[] = [];

      if (catId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${catId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryRelatedQuestions.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryRelatedQuestions.name);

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
              "answer.updated_at AS updated_at",
              "doctor.last_name AS last_name",
              "docSlug.slug AS docSlug",
              "doctor.title_name AS title_name",
              "answer.body AS answer_body",
              "answer.author_type AS answer_author_type",
              "answer.author_id AS answer_author_id",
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
              "question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1"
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
            .where("question.status_id = 1 AND answer.status_id = 1")
            .groupBy("question.id")
            // .orderBy("question.created_at", "DESC");
            .orderBy("RAND()");

          if (catId) {
            questionQuery = questionQuery.innerJoin(
              QuestionCategory,
              "questionCategory",
              "questionCategory.category_id = :catId AND questionCategory.question_id = question.id",
              { catId }
            );
          }

          let questions = await questionQuery.getRawMany();

          if (questions?.length > 0) result = questions;

          await redis.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${catId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getPatientStoriesByCategoryIds(
    categoryIds: number[]
  ): Promise<GetPatientStoryEntity[]> {
    try {
      let result: GetPatientStoryEntity[] = [];

      if (categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.PATIENT_STORIES}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CATEGORY,
            this.getPatientStoriesByCategoryIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getPatientStoriesByCategoryIds.name
          );

          const patientStories = await getQueryManager()
            .createQueryBuilder(PatientStory, "patientStory")
            .select([
              "patientStory.id AS id",
              "patientStory.title AS title",
              "patientStory.description AS description",
              "page.url AS url",
              "media.name AS media_name",
            ])
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.categorizable_id = patientStory.id AND categorizable.categorizable_type = 'PatientStory'"
            )
            .innerJoin(Page, "page", "page.id = patientStory.page_id")
            .leftJoin(
              Media,
              "media",
              "media.entity_id = patientStory.id AND media.entity_type = 'PatientStory' AND media.purpose = 'patient_story_banner'"
            )
            .where("categorizable.category_id IN (:...categoryIds)", {
              categoryIds,
            })
            .andWhere("patientStory.status_id = 1")
            .andWhere("page.is_active = 1")
            .limit(10)
            .getRawMany();

          patientStories.forEach((patientStory) => {
            result.push({
              id: patientStory.id,
              title: patientStory.title,
              description: patientStory.description,
              url: patientStory?.slug,
              banner: {
                url: patientStory?.media_name
                  ? getImageUrl(patientStory.media_name)
                  : null,
                alt_text: "Patient Story Banner Image",
              },
            });
          });

          await redisClient.set(redisKey, JSON.stringify(patientStories), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getBlogsByCategoryId(
    categoryId: number | undefined
  ): Promise<GetBlogEntity[]> {
    try {
      let result: GetBlogEntity[] = [];

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.CATEGORY_RELATED_BLOGS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getBlogsByCategoryId.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getBlogsByCategoryId.name);

          const blogPages = await getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select([
              "blog.id AS id",
              "blog.title AS title",
              "blog.description AS description",
              "page.url AS url",
              "media.name AS media_name",
            ])
            .innerJoin(
              Categorizable,
              "categorizable",
              "blog.id = categorizable.categorizable_id AND categorizable.categorizable_type = 'Blog'"
            )
            .innerJoin(Page, "page", "page.id = blog.page_id")
            .leftJoin(
              Media,
              "media",
              "media.entity_id = blog.id AND media.entity_type = 'Blog' AND media.purpose = 'blog_banner'"
            )
            .where("page.is_active = 1")
            .andWhere("categorizable.category_id = :categoryId", { categoryId })
            .andWhere("blog.status_id = 1")
            .groupBy("blog.id")
            .limit(5)
            .getRawMany();

          blogPages.forEach((blog) => {
            result.push({
              id: blog.id,
              title: blog.title,
              description: blog.description,
              url: blog.url,
              banner: {
                url: blog?.media_name ? getImageUrl(blog.media_name) : null,
                alt_text: "Blog Banner Image",
              },
            });
          });

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getBlogsByCategoryIdForListing(
    categoryId: number | undefined,
    page: number = 1,
    perPage: number = 9
  ): Promise<{ data: GetBlogListingEntity[], total: number }> {
    try {
      let result: GetBlogListingEntity[] = [];
      let total = 0;

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.BLOG_BY_CATEGORY}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}:${ASSISTED_KEYS.PAGE_NUMBER}#${page}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getBlogsByCategoryIdForListing.name);
          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getBlogsByCategoryIdForListing.name);

          // Get total count
          const countQuery = getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select("COUNT(DISTINCT blog.id)", "count")
            .innerJoin(
              Categorizable,
              "categorizable",
              "blog.id = categorizable.categorizable_id AND categorizable.categorizable_type = 'Blog'"
            )
            .innerJoin(Page, "page", "page.id = blog.page_id")
            .where("page.is_active = 1")
            .andWhere("categorizable.category_id = :categoryId", { categoryId })
            .andWhere("blog.status_id = 1");

          const countResult = await countQuery.getRawOne();
          total = parseInt(countResult.count);

          // Get paginated results
          const blogPages = await getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select([
              "blog.id AS id",
              "blog.title AS title",
              "blog.description AS description",
              "blog.author_id AS author_id",
              "blog.author_type AS author_type",
              "blog.reviewed_by AS reviewed_by",
              "blog.created_at AS created_at",
              "blog.updated_at AS updated_at",
              "page.url AS url",
              "media.name AS media_name",
              "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS categories"
            ])
            .innerJoin(
              Categorizable,
              "categorizable",
              "blog.id = categorizable.categorizable_id AND categorizable.categorizable_type = 'Blog'"
            )
            .innerJoin(Page, "page", "page.id = blog.page_id")
            .leftJoin(
              Media,
              "media",
              "media.entity_id = blog.id AND media.entity_type = 'Blog' AND media.purpose = 'blog_banner'"
            )
            .leftJoin("categorizable.category", "category")
            .innerJoin(
              "category.slug",
              "category_slug",
              "category_slug.sluggable_type = 'Category'"
            )
            .where("page.is_active = 1")
            .andWhere("categorizable.category_id = :categoryId", { categoryId })
            .andWhere("blog.status_id = 1")
            .groupBy("blog.id")
            .orderBy("blog.created_at", "DESC")
            .offset((page - 1) * perPage)
            .limit(perPage)
            .getRawMany();

          blogPages.forEach((blog) => {
            result.push({
              id: blog.id,
              title: blog.title,
              description: blog.description,
              url: blog.url,
              author_id: blog.author_id,
              author_type: blog.author_type,
              reviewed_by: blog.reviewed_by,
              created_at: blog.created_at,
              updated_at: blog.updated_at,
              categories: JSON.parse(blog.categories || '[]'),
              banner: {
                url: blog?.media_name ? getImageUrl(blog.media_name) : null,
                alt_text: "Blog Banner Image",
              }
            });
          });

          const response = { data: result, total };
          await redis.set(redisKey, JSON.stringify(response), {
            EX: EXPIRY.ONE_DAY,
          });

          return response;
        }
      }

      return { data: result, total };
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCategoryById(
    categoryId: number | undefined
  ): Promise<GetCategoryEntity> {
    try {
      let result: GetCategoryEntity = null;

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.CATEGORY_BY_ID}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryById.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryById.name);

          const category = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "category.facility_listing_type AS facility_listing_type",
              "category.parent_id AS parent_id",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.id = :categoryId", {
              categoryId,
            })
            .getRawOne();

          if (category) result = category;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  /** @deprecated */
  async getServiceIdsByCategoryId(
    categoryId: number | undefined,
    listingPageType?: ENTITY.AREA | ENTITY.CITY | ENTITY.COUNTRY
  ): Promise<number[]> {
    try {
      let result: number[] = [];

      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY_SERVICE_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getServiceIdsByCategoryId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getServiceIdsByCategoryId.name);

          let serviceIdsQB = getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select(["service.id AS service_id"])
            .innerJoin(
              Service,
              "service",
              "service.id = cbl.categorizable_id AND cbl.categorizable_type = 'Service'"
            )
            .where("cbl.category_id = :categoryId", { categoryId });

          if (listingPageType === ENTITY.AREA)
            serviceIdsQB = serviceIdsQB.andWhere("service.has_area_page = 1");
          else if (listingPageType === ENTITY.CITY)
            serviceIdsQB = serviceIdsQB.andWhere("service.has_city_page = 1");
          else if (listingPageType === ENTITY.COUNTRY)
            serviceIdsQB = serviceIdsQB.andWhere(
              "service.has_country_page = 1"
            );

          let serviceIds = await serviceIdsQB.getRawMany();

          serviceIds = serviceIds.map((obj) => {
            return obj.service_id;
          });

          await redis.set(
            `${REDIS_KEYS.CATEGORY_SERVICE_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(serviceIds),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          result = serviceIds;
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getServiceIdsByCategoryIds(
    categoryIds: number[] | undefined,
    listingPageType?: ENTITY.AREA | ENTITY.CITY | ENTITY.COUNTRY
  ): Promise<number[]> {
    try {
      let result: number[] = [];

      if (categoryIds && categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.CATEGORY_SERVICE_IDS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getServiceIdsByCategoryId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getServiceIdsByCategoryId.name);

          let serviceIdsQB = getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select(["service.id AS service_id"])
            .innerJoin(
              Service,
              "service",
              "service.id = cbl.categorizable_id AND cbl.categorizable_type = 'Service'"
            )
            .where("cbl.category_id IN (:...categoryIds)", { categoryIds });

          if (listingPageType === ENTITY.AREA)
            serviceIdsQB = serviceIdsQB.andWhere("service.has_area_page = 1");
          else if (listingPageType === ENTITY.CITY)
            serviceIdsQB = serviceIdsQB.andWhere("service.has_city_page = 1");
          else if (listingPageType === ENTITY.COUNTRY)
            serviceIdsQB = serviceIdsQB.andWhere(
              "service.has_country_page = 1"
            );

          let serviceIds = await serviceIdsQB.getRawMany();

          serviceIds = serviceIds.map((obj) => {
            return obj.service_id;
          });

          await redis.set(redisKey, JSON.stringify(serviceIds), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });

          result = serviceIds;
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getFaqsByCategoryId(categoryId: number | undefined): Promise<
    {
      id: number;
      question: string;
      answer: string;
    }[]
  > {
    try {
      let result: {
        id: number;
        question: string;
        answer: string;
      }[] = [];

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.CATEGORY_FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getFaqsByCategoryId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getFaqsByCategoryId.name);

          const faqs = await getQueryManager()
            .createQueryBuilder(CategoryFaq, "catFaq")
            .select([
              "faq.id AS id",
              "faq.question AS question",
              "faq.answer AS answer",
            ])
            .where("catFaq.category_id = :categoryId", { categoryId })
            .innerJoin(Faq, "faq", "faq.id = catFaq.faq_id")
            .limit(8)
            .getRawMany();

          if (faqs.length > 0) result = faqs;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationIdsByCategoryId(
    categoryId: number | undefined
  ): Promise<number[]> {
    try {
      let result: number[] = [];

      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY_SPECIALIZATION_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.CATEGORY,
            this.getSpecializationIdsByCategoryId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getSpecializationIdsByCategoryId.name
          );

          const specializationIds = await getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select(["cbl.categorizable_id AS id"])
            .where(
              "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
              { categoryId }
            )
            .getRawMany();

          result = specializationIds.map((spec) => {
            return spec.id;
          });

          await redis.set(
            `${REDIS_KEYS.CATEGORY_SPECIALIZATION_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchCategories(keyword: string) {
    try {
      if (keyword) {
        const redisKey = `${REDIS_KEYS.SEARCH_CATEGORIES}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchCategories.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchCategories.name);
          const categories = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.name LIKE :keyword", { keyword: `%${keyword}%` })
            .getRawMany();

          if (categories)
            await redisClient.set(redisKey, JSON.stringify(categories), {
              EX: EXPIRY.SEVEN_DAYS, //30 days
            });

          return categories;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationsByCategoryId(
    categoryId: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CATEGORY,
            this.getSpecializationsByCategoryId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getSpecializationsByCategoryId.name
          );

          let specializations = await getQueryManager()
            .createQueryBuilder(Specialization, "spec")
            .select(["spec.id AS id", "spec.name AS name", "slug.slug AS slug"])
            .leftJoin(
              Categorizable,
              "cbl",
              "cbl.categorizable_id = spec.id AND cbl.categorizable_type = 'Specialization'"
            )
            .leftJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Specialization' AND slug.sluggable_id = spec.id"
            )
            .where("cbl.category_id = :categoryId", { categoryId })
            .getRawMany();

          if (specializations.length > 0) result = specializations;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getServicesByCategoryId(
    categoryId: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.CATEGORY_SERVICES}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getServicesByCategoryId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getServicesByCategoryId.name);

          let services = await getQueryManager()
            .createQueryBuilder(Service, "service")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .leftJoin(
              Categorizable,
              "cbl",
              "cbl.categorizable_id = service.id AND cbl.categorizable_type = 'Service'"
            )
            .leftJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Service' AND slug.sluggable_id = service.id"
            )
            .where("cbl.category_id = :categoryId", { categoryId })
            .getRawMany();

          if (services.length > 0) result = services;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  /** @deprecated */
  async getParentCategory(categoryId: number | undefined): Promise<{
    id: number;
    name: string;
    slug: string;
    facility_listing_type: string;
  } | null> {
    try {
      let result: {
        id: number;
        name: string;
        slug: string;
        facility_listing_type: string;
      } | null = null;

      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.PARENT_CATEGORY_ID}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getParentCategory.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getParentCategory.name);

          const parentCat = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
              "category.facility_listing_type AS facility_listing_type",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.id = :childId", {
              childId: categoryId,
            })
            .andWhere("category.id != :categoryId", {
              categoryId,
            })
            .getRawOne();

          if (parentCat) result = parentCat;

          await redis.set(
            `${REDIS_KEYS.PARENT_CATEGORY_ID}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getParentCategoryByCategoryId(
    categoryId: number | undefined
  ): Promise<GetCategoryEntity> {
    try {
      let result: GetCategoryEntity = null;

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.PARENT_CATEGORY_BY_CATEGORY_ID}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getParentCategoryByCategoryId.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getParentCategoryByCategoryId.name
          );

          const parentCat = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "parentCat.id AS id",
              "parentCat.name AS name",
              "slug.slug AS slug",
              "parentCat.facility_listing_type AS facility_listing_type",
            ])
            .innerJoin(
              Category,
              "parentCat",
              "parentCat.id = category.parent_id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = parentCat.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.id = :categoryId", {
              categoryId,
            })
            .getRawOne();

          if (parentCat) result = parentCat;

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getParentCategories(): Promise<GetCategoryEntity[]> {
    try {
      let result: {
        id: number;
        name: string;
        slug: string;
        facility_listing_type: string;
      }[] = [];

      const redisKey = `${REDIS_KEYS.PARENT_CATEGORIES}`;
      const cacheResults = await redis.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getParentCategories.name);

        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getParentCategories.name);

        result = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select([
            "category.id AS id",
            "category.name AS name",
            "slug.slug AS slug",
            "category.facility_listing_type AS facility_listing_type",
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.parent_id IS NULL")
          .getRawMany();

        await redis.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.FOURTEEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getChildCategories(
    categoryId: number | undefined
  ): Promise<
    { id: number; name: string; slug: string; facility_listing_type: string }[]
  > {
    try {
      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CHILD_CATEGORIES}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getChildCategories.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getChildCategories.name);

          const childCategories = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
              "category.facility_listing_type AS facility_listing_type",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.parent_id = :categoryId", {
              categoryId,
            })
            .getRawMany();

          await redis.set(
            `${REDIS_KEYS.CHILD_CATEGORIES}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(childCategories),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return childCategories;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getChildCategoriesHavingFacilitiesByCategoryId(
    categoryId: number | undefined,
    facilityType: FACILITY_TYPE
  ): Promise<GetCategoryEntity[]> {
    try {
      let result: GetCategoryEntity[] = [];

      if (categoryId) {
        const redisKey = `${REDIS_KEYS.CHILD_CATEGORIES_HAVING_FACILITIES}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}:${ASSISTED_KEYS.FACILITY_TYPE}#${facilityType}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.CATEGORY,
            this.getChildCategoriesHavingFacilitiesByCategoryId.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getChildCategoriesHavingFacilitiesByCategoryId.name
          );

          const childCategories = await this.getChildCategories(categoryId);

          const childCategoryIds = childCategories.map((cat) => {
            return cat?.id;
          });

          if (childCategoryIds.length > 0) {
            const categories = await getQueryManager()
              .createQueryBuilder(Facility, "facility")
              .select([
                "category.id AS id",
                "category.name AS name",
                "slug.slug AS slug",
                "category.facility_listing_type AS facility_listing_type",
              ])
              .innerJoin(
                Category,
                "category",
                "category.id IN (:...childCategoryIds) AND (category.facility_listing_type = :facilityType OR category.facility_listing_type = 'Both')",
                {
                  childCategoryIds,
                  facilityType: _.capitalize(facilityType),
                }
              )
              .innerJoin(
                Slug,
                "slug",
                "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
              )
              .where(
                "facility.type = :facilityType AND facility.status_id = 1",
                {
                  facilityType: _.capitalize(facilityType),
                }
              )
              .groupBy("category.id")
              .having("COUNT(DISTINCT facility.id) > 3")
              .limit(10)
              .getRawMany();

            if (categories.length > 0) result = categories;
          }

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getCategoriesByCategoryIds(categoryIds: number[]) {
    try {
      if (categoryIds.length > 0) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORIES_BY_CATEGORY_IDS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoriesByCategoryIds.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoriesByCategoryIds.name);
          const categories = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "slug.slug AS slug",
              "category.facility_listing_type AS facility_listing_type",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.parent_id IS NULL")
            .andWhere("category.id IN (:...categoryIds)", { categoryIds })
            .getRawMany();
          if (categories.length > 0)
            await redis.set(
              `${REDIS_KEYS.CATEGORIES_BY_CATEGORY_IDS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
              JSON.stringify(categories),
              {
                EX: EXPIRY.FOURTEEN_DAYS,
              }
            );

          return categories;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoryHospitalCountByCityId(
    categoryId: number,
    cityId: number | undefined,
    facilityType: string
  ) {
    try {
      if (categoryId && cityId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY_HOSPITAL_COUNT}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}:${ASSISTED_KEYS.CITY_ID}#${cityId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.CATEGORY,
            this.getCategoryHospitalCountByCityId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.CATEGORY,
            this.getCategoryHospitalCountByCityId.name
          );

          const hospitalCount = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.category_id = :categoryId AND categorizable.categorizable_type = 'Specialization'",
              { categoryId }
            )
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_id = categorizable.categorizable_id AND specOwner.specialization_owners_type = 'Facility'"
            )
            .innerJoin(
              Facility,
              "facility",
              "facility.id = specOwner.specialization_owners_id AND facility.type = :facilityType",
              { facilityType }
            )
            .where("facility.city_id = :cityId AND status_id = 1", {
              cityId,
            })
            .getCount();

          if (hospitalCount)
            await redis.set(
              `${REDIS_KEYS.CATEGORY_HOSPITAL_COUNT}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}:${ASSISTED_KEYS.CITY_ID}#${cityId}`,
              JSON.stringify(hospitalCount),
              {
                EX: EXPIRY.SEVEN_DAYS,
              }
            );

          return hospitalCount;
        }
      }

      return;
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default CategoryRepository;
