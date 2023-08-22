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
  Question,
  QuestionCategory,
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
import { GetCategoryEntity, GetSpecEntity } from "../types/GetEntity.type";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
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
              EX: EXPIRY.SIXTY_DAYS,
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

  async getCategoryLinks(
    cityId: number,
    specIds: number[],
    categoryIds: number[]
  ) {
    try {
      if (cityId && specIds.length > 0 && categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryLinks.name);

          if (categoryIds.length === 0 || specIds.length === 0) return [];
          const categories: {
            category_name: string;
            slug: string;
          }[] = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select(["category.name AS name", "slug.slug AS slug"])
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.category_id = category.id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_id = categorizable.categorizable_id"
            )
            .innerJoin(
              Facility,
              "facility",
              "facility.id = specOwner.specialization_owners_id AND specOwner.specialization_owners_type = 'Facility'"
            )
            .where("specOwner.specialization_id IN (:...specIds)", { specIds })
            .andWhere("category.id IN (:...categoryIds)", { categoryIds })
            .groupBy("category.name")
            .having("COUNT(DISTINCT facility.id) > 5")
            .andWhere("facility.type = 'Hospital'")
            .andWhere("category.parent_id IS NULL")
            .andWhere("facility.city_id = :cityId", { cityId })
            .limit(10)
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.CATEGORY_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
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

  async getCategoryRelatedQuestions(catId: number | undefined): Promise<
    | {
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
    | []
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
            .orderBy("question.created_at", "DESC");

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

  async getCategoryRelatedBlogs(category: { id: number }) {
    try {
      if (category?.id) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryRelatedBlogs.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryRelatedBlogs.name);

          const blogPages = await getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select([
              "blog.id, blog.title, blog.description, slug.slug AS blog_slug,media.name",
            ])
            .leftJoin(Slug, "slug", "slug.sluggable_id = blog.id")
            .where("slug.sluggable_type = 'Blog'")
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.category_id = :categoryId AND categorizable.categorizable_type = 'Blog'",
              { categoryId: category.id }
            )
            .innerJoin(Page, "page", "page.id = blog.page_id")
            .leftJoin(
              Media,
              "media",
              "media.entity_id = blog.id AND media.entity_type = 'Blog' AND media.purpose = 'blog_banner'"
            )
            .andWhere("page.is_active = true")

            .andWhere(
              "blog.id= categorizable.categorizable_id AND blog.status_id = 1"
            )
            .groupBy("blog.id")
            .limit(5)
            .getRawMany();

          let result: any = [];

          blogPages.forEach((blog: any) => {
            result.push({
              id: blog.id,
              label: blog.title,
              description: blog.description,
              url: `/blog/${blog?.blog_slug}`,
              banner: {
                url: blog?.name ? getImageUrl(blog.name) : null,
                alt_text: "Blog Banner Image",
              },
              slug: blog.blog_slug,
            });
          });

          await redis.set(
            `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return result;
        }
      }
      return [];
    } catch (error) {
      handleDbException(error);
    }
  }

  async getCategoryById(categoryId: number | undefined) {
    try {
      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getCategoryById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getCategoryById.name);

          const category = await getQueryManager()
            .createQueryBuilder(Category, "category")
            .select([
              "category.id AS id",
              "category.name AS name",
              "category.facility_listing_type AS facility_listing_type",
              "slug.slug AS slug",
              "category.parent_id AS parent_id",
              "category.deleted_at AS deleted_at",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
            )
            .where("category.id = :categoryId", { categoryId })
            .getRawOne();

          if (category)
            await redis.set(
              `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
              JSON.stringify(category),
              {
                EX: EXPIRY.SIXTY_DAYS,
              }
            );
          return category;
        }
      }
      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServiceIdsByCategoryId(
    categoryId: number | undefined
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

          let serviceIds = await getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select(["cbl.categorizable_id AS service_id"])
            .where(
              "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Service'",
              { categoryId }
            )
            .getRawMany();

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
        const cacheResults = await redis.get(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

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

          await redisClient.set(
            `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error) {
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
              EX: EXPIRY.THIRTY_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationsByCategoryId(
    categoryId: number | undefined
  ): Promise<{ id: number; name: string; slug: string }[] | null> {
    try {
      let result: { id: number; name: string; slug: string }[] = [];

      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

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
            .createQueryBuilder(Categorizable, "cbl")
            .select([
              "cbl.categorizable_id AS id",
              "spec.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(Specialization, "spec", "spec.id = cbl.categorizable_id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Specialization' AND slug.sluggable_id = spec.id"
            )
            .where(
              "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
              { categoryId }
            )
            .getRawMany();

          if (specializations.length > 0) result = specializations;

          await redis.set(
            `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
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

  async getSpecializationsHavingDoctorsByCategoryId(
    categoryId: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (categoryId) {
        const cacheResults = await redis.get(
          `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
        );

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
            .createQueryBuilder(Categorizable, "cbl")
            .select(["spec.id AS id", "spec.name AS name", "slug.slug AS slug"])
            .innerJoin(Specialization, "spec", "spec.id = cbl.categorizable_id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Specialization' AND slug.sluggable_id = spec.id"
            )
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = specOwner.specialization_owners_id"
            )
            .where(
              "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
              { categoryId }
            )
            .groupBy("spec.id")
            .having("COUNT(DISTINCT doctor.id) > 3")
            .limit(10)
            .getRawMany();

          if (specializations.length > 0) result = specializations;

          await redis.set(
            `${REDIS_KEYS.CATEGORY_SPECIALIZATIONS_HAVING_DOCTORS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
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
              EX: EXPIRY.THIRTY_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getParentCategories(): Promise<
    {
      id: number;
      name: string;
      slug: string;
      facility_listing_type: string;
    }[]
  > {
    try {
      let result: {
        id: number;
        name: string;
        slug: string;
        facility_listing_type: string;
      }[] = [];

      const cacheResults = await redis.get(`${REDIS_KEYS.PARENT_CATEGORIES}`);

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getParentCategories.name);

        return JSON.parse(cacheResults);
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

        await redis.set(
          `${REDIS_KEYS.PARENT_CATEGORIES}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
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
            .where("category.parent_id = :categoryId", { categoryId })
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
                EX: EXPIRY.THIRTY_DAYS,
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
