import { getQueryManager } from "../core/dataLayes/manager";
import { Blog, Media, Page, Question, Specialization } from "../entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import { Slug } from "../entity/slug.entity";
import DbException from "../exceptions/Db.exception";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import redis from "../plugins/redis";
import { getImageUrl } from "../services/image.service";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { getLastEditAttribute } from "../utils/index.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
class CategoryRepository {
  async getCategoryBySlug(categorySlug: string) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CATEGORY_SLUG}:${ASSISTED_KEYS.CATEGORY_SLUG}#${categorySlug}`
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
          `${REDIS_KEYS.CATEGORY_SLUG}:${ASSISTED_KEYS.CATEGORY_SLUG}#${categorySlug}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.SIXTY_DAYS,
          }
        );
        return result;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoryRelatedQuestions(category: {
    id: number;
    name: string;
    slug: string;
  }) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getCategoryRelatedQuestions.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getCategoryRelatedQuestions.name);

        let related_questions: any = {
          label: "",
          questions_count: "",
          hub_page_link: "",
          questions: [],
        };

        related_questions.hub_page_link = `/questions/${category.slug}`;

        let questions = await getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS question_body",
            "question_slug.slug AS question_slug",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "question.author_id",
            "question.author_type",
            "question.created_at",
            "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body,'updated_at',answer.updated_at, 'author_type',answer.author_type,'first_name',doctor.first_name,'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name, 'display_pcture', media.name))as top_answer",
            "qcategory.category_id",
          ])
          .innerJoin(
            "question.answers",
            "answer",
            "answer.author_type = 'Doctor'"
          )
          .orderBy("answer.created_at", "DESC")
          .groupBy("answer.id")
          .groupBy("question.id")
          .innerJoin("answer.doctor", "doctor")
          .leftJoin(
            "doctor.slug",
            "slug",
            "slug.sluggable_id = doctor.id and slug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            Media,
            "media",
            "doctor.id = media.entity_id AND media.entity_type = 'Doctor'"
          )
          .leftJoin(
            "question.slug",
            "question_slug",
            "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            "question.questionCategory",
            "qcategory",
            "qcategory.category_id =:categoryId",
            { categoryId: category.id }
          )
          .innerJoin("qcategory.category", "category")

          .orderBy("question.created_at", "DESC")
          .where("question.status_id = 1 and answer.status_id = 1")
          .execute();

        related_questions.questions_count = questions.length;
        questions = questions.slice(0, 5);
        related_questions.label = `Question and Answers on ${category.name} (${related_questions.questions_count})`;
        const length =
          related_questions.questions_count < 5
            ? related_questions.questions_count
            : 5;

        for (let i = 0; i < length; i++) {
          related_questions.questions.push({
            body: questions[i].question_body,
            slug: questions[i].question_slug,
            meta_text: `${questions[i].patient_gender} | ${questions[i].patient_age}`,
            updated_at: getLastEditAttribute(
              new Date(questions[i].top_answer[0].updated_at)
            ),
            top_answer: {
              body: questions[i].top_answer[0].body,
              author: {
                author_type: questions[i].top_answer[0].author_type,
                full_name: `${questions[i].top_answer[0].title_name} ${questions[i].top_answer[0].first_name} ${questions[i].top_answer[0].last_name}`,
                display_picture: questions[i].top_answer[0].display_pcture
                  ? {
                      url: getImageUrl(
                        questions[i].top_answer[0].display_pcture,
                        "doctor_listing_desktop"
                      ),
                      alt_text: `${questions[i].top_answer[0].first_name}'s logo`,
                    }
                  : {
                      url: null,
                      alt_text: `${questions[i].top_answer[0].first_name}'s logo`,
                    },
              },

              url: `/doctor/${questions[i].top_answer[0].slug}`,
              slug: questions[i].top_answer[0].slug,
            },
          });
        }

        await redis.set(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
          JSON.stringify(related_questions),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );

        return related_questions;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getCategoryRelatedBlogs(category: { id: number }) {
    try {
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
    } catch (error) {
      throw error;
    }
  }

  async getCategoryById(categoryId: number) {
    try {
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
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoryByServiceId(serviceId: number | undefined) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let category = await getQueryManager()
          .createQueryBuilder(Categorizable, "cbl")
          .select([
            "cbl.category_id AS category_id, slug.slug AS category_slug, category.name AS category_name",
          ])
          .leftJoin(Slug, "slug", "slug.sluggable_id = category_id")
          .innerJoin(Category, "category", "category.id = slug.sluggable_id")
          .where("slug.sluggable_type = 'Category'")
          .andWhere(
            "cbl.categorizable_id = :serviceId AND cbl.categorizable_type = 'Service'",
            { serviceId }
          )
          .getRawOne();
        if (!category) {
          category = await getQueryManager()
            .createQueryBuilder(Categorizable, "cbl")
            .select([
              "cbl.category_id AS category_id, slug.slug AS category_slug, category.name AS category_name",
            ])
            .leftJoin(Slug, "slug", "slug.sluggable_id = category_id")
            .innerJoin(Category, "category", "category.id = slug.sluggable_id")
            .where("slug.sluggable_type = 'Category'")
            .andWhere(
              "cbl.categorizable_id = :serviceId AND cbl.categorizable_type = 'Service'",
              { serviceId }
            )
            .getRawOne();
        }
        await redis.set(
          `${REDIS_KEYS.CATEGORY}:${ASSISTED_KEYS.SERVICE_ID}#${serviceId}`,
          JSON.stringify(category),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );
        return category;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryServiceIds(categoryId: number) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CATEGORY_SERVICE_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let ServiceIds = await getQueryManager()
          .createQueryBuilder(Categorizable, "cbl")
          .select(["cbl.categorizable_id AS service_id"])
          .where(
            "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Service'",
            { categoryId }
          )
          .getRawMany();
        ServiceIds = ServiceIds.map((obj) => {
          return obj.service_id;
        });
        await redis.set(
          `${REDIS_KEYS.CATEGORY_SERVICE_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(ServiceIds),
          {
            EX: EXPIRY.SEVEN_DAYS, //7 days
          }
        );
        return ServiceIds;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategorySpecializationIds(categoryId: number) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CATEGORY_SPECIALIZATION_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let SpecializationIds: {
          specialization_id: number;
        }[] = await getQueryManager()
          .createQueryBuilder(Categorizable, "cbl")
          .select(["cbl.categorizable_id AS specialization_id"])
          .where(
            "cbl.category_id = :categoryId AND cbl.categorizable_type = 'Specialization'",
            { categoryId }
          )
          .getRawMany();
        let specIds: number[] = [];
        specIds = SpecializationIds.map((obj) => {
          return obj.specialization_id;
        });
        await redis.set(
          `${REDIS_KEYS.CATEGORY_SPECIALIZATION_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
          JSON.stringify(specIds),
          {
            EX: EXPIRY.SEVEN_DAYS, //7 days
          }
        );
        return specIds;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationOfCategory(categoryId: number) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.SPECIALIZATION_OF_CATEGORY}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let Specializations:
          | {
              id: number;
              name: string;
            }
          | undefined = await getQueryManager()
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
          .getRawOne();
        if (Specializations)
          await redis.set(
            `${REDIS_KEYS.SPECIALIZATION_OF_CATEGORY}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(Specializations),
            {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            }
          );
        return Specializations;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getParentCategoryId(categoryId: number, categoryName: string) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.PARENT_CATEGORY_ID}:${ASSISTED_KEYS.SERVICE_ID}#${categoryId}:${ASSISTED_KEYS.CATEGORY_NAME}:${categoryName}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const parentId = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select([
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
          .andWhere("category.name != :name", {
            name: categoryName,
          })
          .getRawOne();
        if (parentId)
          await redis.set(
            `${REDIS_KEYS.PARENT_CATEGORY_ID}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}:${ASSISTED_KEYS.CATEGORY_NAME}:${categoryName}`,
            JSON.stringify(parentId),
            {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            }
          );
        return parentId;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getChildCategoryIds(categoryId: number) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CHILD_CATEGORY_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const childCategoryIds = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select([
            "category.name AS name",
            "slug.slug AS slug",
            "category.facility_listing_type AS facility_listing_type",
          ])

          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("category.parent_id = :parentId", {
            parentId: categoryId,
          })
          .limit(3)
          .getRawMany();
        if (childCategoryIds.length > 0)
          await redis.set(
            `${REDIS_KEYS.CHILD_CATEGORY_IDS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(childCategoryIds),
            {
              EX: EXPIRY.THIRTY_DAYS, //30 days
            }
          );
        return childCategoryIds;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getHubCategories() {
    try {
      const cacheResults = await redis.get(`${REDIS_KEYS.HUB_CATEGORIES}`);
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const hubCategories = await getQueryManager()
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
          `${REDIS_KEYS.CATEGORY}`,
          JSON.stringify(hubCategories),
          {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          }
        );

        return hubCategories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getChildCategories(categoryId: number) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CHILD_CATEGORIES}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
        if (childCategories.length > 0)
          await redis.set(
            `${REDIS_KEYS.CHILD_CATEGORIES}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryId}`,
            JSON.stringify(childCategories),
            {
              EX: EXPIRY.THIRTY_DAYS,
            }
          );
        return childCategories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoriesByCategoryIds(categoryIds: number[]) {
    try {
      const cacheResults = await redis.get(
        `${REDIS_KEYS.CATEGORIES_BY_CATEGORY_IDS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default CategoryRepository;
