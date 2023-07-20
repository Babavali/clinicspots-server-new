import { getQueryManager } from "../core/dataLayes/manager";
import {
  Blog,
  Categorizable,
  Doctor,
  Media,
  Page,
  Question,
  Slug,
  Tag,
} from "../entity";
import DbException from "../exceptions/Db.exception";
import { PageMetaDto, PageDto, PageOptionsDto } from "../dtos";
import { redisClient } from "../loaders/redis";
import {
  ASSISTED_KEYS_ENUM,
  REDIS_KEYS,
} from "../utils/enums/redisQueryParameters.enum";
class BlogRepository {
  async getBlogBySlug(blogSlug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS_ENUM.BLOG_SLUG}#${blogSlug}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const blogPage = await getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id AS id",
            "blog.type AS type",
            "blog.title AS title",
            "slug.slug AS slug",
            "blog.description AS description",
            "blog.body AS body",
            "blog.meta_data AS meta_data",
            "blog.updated_at AS updated_at",
            "blog.created_at AS created_at",
            "blog.status_id AS status_id",
            "blog.author_id AS author_id",
            "banner.name AS banner_name",
            "doctor.id AS doctor_id",
            "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author",
            "JSON_OBJECT('slug',docSlug.slug, 'first_name', doctor.first_name,'slug', docSlug.slug, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', doceducation.course, 'college', doceducation.college, 'graduation_year', doceducation.graduation_year))), 'doctor_image', media.name) AS doctor",
            "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category_obj",
            "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
          ])
          .addSelect(
            "(select Count((view.id)) from views view where view.viewable_id=blog.id and viewable_type='Blog')",
            "view_count"
          )
          .leftJoin("blog.slug", "slug", "slug.slug = :blogSlug", { blogSlug })
          .leftJoin("blog.employee", "employee")
          .leftJoin("blog.doctor", "doctor")
          .leftJoin(
            Slug,
            "docSlug",
            "docSlug.sluggable_type = 'Doctor' AND docSlug.sluggable_id = doctor.id"
          )
          .leftJoin("doctor.doctor_education", "doceducation")
          .leftJoin(
            "blog.categorizable",
            "categorizable",
            "categorizable.categorizable_type='Blog'"
          )
          .leftJoin(
            "blog.media",
            "banner",
            "banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
          )
          .leftJoin("categorizable.category", "category")
          .innerJoin(
            "category.slug",
            "category_slug",
            "category_slug.sluggable_type = 'Category'"
          )
          .leftJoin(
            "blog.taggable",
            "taggable",
            "taggable.taggable_type='Blog'"
          )
          .leftJoin("taggable.tag", "tag")
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .where("blog.status_id = 1")
          .andWhere(
            "slug.sluggable_id = blog.id and slug.sluggable_type = 'Blog'"
          )
          .getRawOne();

        await redisClient.set(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS_ENUM.BLOG_SLUG}#${blogSlug}`,
          JSON.stringify(blogPage),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return blogPage;
      }
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }

  async getRelatedBlogs(categoryIds: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS_ENUM.CATEGORY_IDS}#${categoryIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const relatedBlogs = await getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id, blog.title, blog.description, slug.slug AS blog_slug,media.name",
          ])
          .leftJoin(Slug, "slug", "slug.sluggable_id = blog.id")
          .where("slug.sluggable_type = 'Blog'")
          .innerJoin(
            Categorizable,
            "categorizable",
            "categorizable.category_id IN (:...categoryIds) AND categorizable.categorizable_type = 'Blog'",
            { categoryIds }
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

        await redisClient.set(
          `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS_ENUM.CATEGORY_IDS}#${categoryIds}`,
          JSON.stringify(relatedBlogs),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return relatedBlogs;
      }
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }

  async getRedirectedBlogByCustomPage(pageId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.REDIRECTED_BLOG}:${ASSISTED_KEYS_ENUM.PAGE_ID}#${pageId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const blogPage = await getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id AS id",
            "blog.type AS type",
            "blog.title AS title",
            "slug.slug AS slug",
            "blog.description AS description",
            "blog.body AS body",
            "blog.updated_at AS updated_at",
            "blog.created_at AS created_at",
            "blog.status_id AS status_id",
            "blog.author_id AS author_id",
            "blog.meta_data AS meta_data",
            "banner.name AS banner_name",
            "doctor.id AS doctor_id",
            "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author",
            "JSON_OBJECT('slug',docSlug.slug,  'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', doceducation.course, 'college', doceducation.college, 'graduation_year', doceducation.graduation_year))), 'doctor_image', media.name) AS doctor",
            "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category_obj",
            "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
          ])
          .where("blog.page_id = :pageId AND blog.status_id = 1", { pageId })

          .addSelect(
            "(select Count((view.id)) from views view where view.viewable_id=blog.id and viewable_type='Blog')",
            "view_count"
          )
          .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
          .leftJoin("blog.employee", "employee")
          .leftJoin("blog.doctor", "doctor")
          .leftJoin(
            "doctor.slug",
            "docSlug",
            "docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin("doctor.doctor_education", "doceducation")
          .leftJoin(
            "blog.categorizable",
            "categorizable",
            "categorizable.categorizable_type='Blog'"
          )
          .leftJoin(
            "blog.media",
            "banner",
            "banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
          )
          .leftJoin("categorizable.category", "category")
          .leftJoin(
            "category.slug",
            "category_slug",
            "category_slug.sluggable_type = 'Category'"
          )
          .leftJoin(
            "blog.taggable",
            "taggable",
            "taggable.taggable_type='Blog'"
          )
          .leftJoin("taggable.tag", "tag")
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .getRawOne();

        await redisClient.set(
          `${REDIS_KEYS.REDIRECTED_BLOG}:${ASSISTED_KEYS_ENUM.PAGE_ID}#${pageId}`,
          JSON.stringify(blogPage),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return blogPage;
      }
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }

  async getRelatedQuestions(category_ids: number[], tag_ids: number[]) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS_ENUM.CATEGORY_IDS}#${category_ids}:${ASSISTED_KEYS_ENUM.TAG_IDS}#${tag_ids}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const Questions = await getQueryManager()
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
            "answer.updated_at AS updated_at",
            "answer.created_at AS created_at",
            "JSON_ARRAYAGG(JSON_OBJECT('body', answer.body, 'author_type', answer.author_type, 'first_name', doctor.first_name, 'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name))as top_answer",
            "qcategory.category_id",
            "media.name AS media_name",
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
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .leftJoin("doctor.slug", "slug", "slug.sluggable_type = 'Doctor'")
          .leftJoin(
            "question.slug",
            "question_slug",
            "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            "question.questionCategory",
            "qcategory",
            "qcategory.category_id IN (:...category_ids)",
            { category_ids }
          )
          .innerJoin("qcategory.category", "category")
          .leftJoin(
            Tag,
            "tag",
            "tag.owner_type = 'City' and tag.id in (:...tag_ids)",
            {
              tag_ids,
            }
          )
          .orderBy("question.created_at", "DESC")
          .where("question.status_id = 1 and answer.status_id = 1")
          .limit(5)
          .execute();
        await redisClient.set(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS_ENUM.CATEGORY_IDS}#${category_ids}:${ASSISTED_KEYS_ENUM.TAG_IDS}#${tag_ids}`,
          JSON.stringify(Questions),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return Questions;
      }
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }

  async getBlogListing(pageOptionsDto: PageOptionsDto) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_LISTING}:${ASSISTED_KEYS_ENUM.PAGE_NUMBER}#${pageOptionsDto.page}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let blogListing = getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.title AS title",
            "blog.description AS description",
            "slug.slug AS slug",
            "blog.author_id AS author_id",
            "blog.author_type AS author_type",
            "banner.name AS banner_name",
            "blog.type AS type",
            "blog.created_at AS created_at",
            "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title, 'type', blog.author_type) AS author",
            "JSON_OBJECT('slug',docSlug.slug,'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website,  'gender', doctor.gender, 'experience', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'role', docexperience.role, 'organisation', docexperience.organisation))), 'doctor_image', media.name) AS doctor",
            "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category_obj",
          ])
          .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
          .leftJoin("blog.employee", "employee")
          .leftJoin(Doctor, "doctor", "blog.reviewed_by = doctor.id")
          .leftJoin(
            "doctor.slug",
            "docSlug",
            "docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin("doctor.doctor_experience", "docexperience")
          .leftJoin(
            "blog.categorizable",
            "categorizable",
            "categorizable.categorizable_type='Blog'"
          )
          .leftJoin(
            "blog.media",
            "banner",
            "banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
          )
          .leftJoin("categorizable.category", "category")
          .innerJoin(
            "category.slug",
            "category_slug",
            "category_slug.sluggable_type = 'Category'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          );

        const blogs = await blogListing
          .where("blog.status_id = 1")
          .groupBy("blog.id")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .orderBy("blog.created_at", "DESC")
          .getRawMany();

        const total = await blogListing.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        await redisClient.set(
          `${REDIS_KEYS.BLOG_LISTING}:${ASSISTED_KEYS_ENUM.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(new PageDto(blogs, pageMetaDto)),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return new PageDto(blogs, pageMetaDto);
      }
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}

export default BlogRepository;
