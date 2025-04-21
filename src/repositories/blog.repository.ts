import { getQueryManager } from "../core/dataLayes/manager";
import {
  Blog,
  Categorizable,
  Doctor,
  Employee,
  Faq,
  Slug,
  Taggable,
} from "../entity";
import { PageMetaDto, PageDto, PageOptionsDto } from "../dtos";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import BadRequestException from "../exceptions/badRequest.exception";
import { InternalException } from "../exceptions";
import _ from "lodash";
import { container } from "../loaders/container";
import { BlogTranslation } from "../entity/blogTranslation";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
class BlogRepository {
  protected utilityService = container.cradle.utilityService;
  protected utilityRepo = container.cradle.utilityRepo;
  async getBlogBySlug(blogSlug: string) {
    try {
      if (blogSlug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.BLOG_SLUG}#${blogSlug}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getBlogBySlug.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getBlogBySlug.name);

          const blogPage = await getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select([
              "blog.id AS id",
              "blog.type AS type",
              "blog.title AS title",
              //"slug.slug AS slug",
              "blog.description AS description",
              "blog.body AS body",
              "blog.meta_data AS meta_data",
              "blog.updated_at AS updated_at",
              "blog.created_at AS created_at",
              "blog.status_id AS status_id",
              "blog.author_id AS author_id",
              "blog.blog_faq AS blog_faq",
              "publishedLog.published_on AS published_on",
              //"banner.name AS banner_name",
              "doctor.id AS doctor_id",
              //"JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author",
              "JSON_OBJECT('slug',docSlug.slug,'id',doctor.id, 'first_name', doctor.first_name,'slug', docSlug.slug, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', doceducation.course, 'college', doceducation.college, 'graduation_year', doceducation.graduation_year)))) AS doctor",
              "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS categories",
              "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
            ])
            .leftJoin("blog.slug", "slug", "slug.slug = :blogSlug", {
              blogSlug,
            })
            //.leftJoin("blog.employee", "employee")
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
            // .leftJoin(
            //   "blog.media",
            //   "banner",
            //   "banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
            // )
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
              "blog.publishedLog",
              "publishedLog",
              "publishedLog.entity_id = blog.id AND publishedLog.entity_type = 'Blog'"
            )
            // .leftJoin(
            //   "doctor.media",
            //   "media",
            //   "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            // )
            .where("blog.status_id = 1")
            .andWhere(
              "slug.sluggable_id = blog.id and slug.sluggable_type = 'Blog'"
            )
            .getRawOne();

          this.utilityService.parseJSONFields(blogPage);

          await redisClient.set(
            `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.BLOG_SLUG}#${blogSlug}`,
            JSON.stringify(blogPage),
            {
              EX: EXPIRY.ONE_DAY,
            }
          );

          return blogPage;
        }
      } else {
        throw new BadRequestException({ message: "Blog Slug not provided" });
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getRedirectedBlogByCustomPage(pageId: number) {
    try {
      if (pageId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.REDIRECTED_BLOG}:${ASSISTED_KEYS.PAGE_ID}#${pageId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getRedirectedBlogByCustomPage.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getRedirectedBlogByCustomPage.name);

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
              "blog.blog_faq AS blog_faq",
              "blog.meta_data AS meta_data",
              // "banner.name AS banner_name",
              "doctor.id AS doctor_id",
              "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author",
              "JSON_OBJECT('slug',docSlug.slug,  'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', doceducation.course, 'college', doceducation.college, 'graduation_year', doceducation.graduation_year)))) AS doctor",
              "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS CATEGORY",
              //"JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
            ])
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
            // .leftJoin(
            //   "blog.media",
            //   "banner",
            //   "banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
            // )
            .leftJoin("categorizable.category", "category")
            .leftJoin(
              "category.slug",
              "category_slug",
              "category_slug.sluggable_type = 'Category'"
            )
            // .leftJoin(
            //   "blog.taggable",
            //   "taggable",
            //   "taggable.taggable_type='Blog'"
            // )
            // .leftJoin("taggable.tag", "tag")
            // .leftJoin(
            //   "doctor.media",
            //   "media",
            //   "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            // )
            .where("blog.page_id = :pageId AND blog.status_id = 1", { pageId })
            .getRawOne();

          this.utilityService.parseJSONFields(blogPage);

          await redisClient.set(
            `${REDIS_KEYS.REDIRECTED_BLOG}:${ASSISTED_KEYS.PAGE_ID}#${pageId}`,
            JSON.stringify(blogPage),
            {
              EX: EXPIRY.ONE_DAY,
            }
          );
          return blogPage;
        }
      }

      return;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getRelatedBlogsByCategoryIds(categoryIds: number[]) {
    try {
      if (categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getRelatedBlogsByCategoryIds.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getRelatedBlogsByCategoryIds.name);

          const relatedBlogs = await getQueryManager()
            .createQueryBuilder(Categorizable, "categorizable")
            .select([
              "blog.id AS id",
              "categorizable.category_id AS category_ids",
              "blog.title AS title",
              "blog.description AS description",
              "slug.slug AS slug",
              "media.name AS banner",
            ])
            .innerJoin(Blog, "blog", "blog.id = categorizable.categorizable_id")
            .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
            .leftJoin(
              "blog.media",
              "media",
              "media.entity_type = 'Blog' and media.purpose = 'blog_banner'"
            )
            .where(
              "categorizable.category_id IN (:...categoryIds) and categorizable.categorizable_type = 'Blog'",
              { categoryIds }
            )
            .andWhere("blog.parent_id IS NULL and blog.status_id = 1")
            .limit(15)
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
            JSON.stringify(relatedBlogs),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return relatedBlogs;
        }
      }
      return [];
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getRelatedFaqs(faqIds: number[]) {
    try {
      if (faqIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_FAQS}:${ASSISTED_KEYS.FAQ_IDS}#${faqIds}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getRelatedFaqs.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getRelatedFaqs.name);

          const faqs = await getQueryManager()
            .createQueryBuilder(Faq, "faq")
            .select(["faq.question AS question", "faq.answer AS answer"])
            .where("faq.id IN (:...faqIds)", { faqIds })
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.RELATED_FAQS}:${ASSISTED_KEYS.FAQ_IDS}#${faqIds}`,
            JSON.stringify(faqs),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return faqs;
        }
      }
      return [];
    } catch (error) {
      throw error;
    }
  }

  async getTranslatedBlogById(
    blogId: number | undefined,
    lang_code: string
  ): Promise<BlogTranslation | null> {
    try {
      let result: BlogTranslation | null = null;

      if (blogId && lang_code) {
        const redisKey = `${REDIS_KEYS.TRANSLATED_BLOG}:${ASSISTED_KEYS.BLOG_ID}#${blogId}:${ASSISTED_KEYS.LANG_CODE}#${lang_code}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getTranslatedBlogById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getTranslatedBlogById.name);
          const translatedBlog = await freegetQueryManager()
            .createQueryBuilder(BlogTranslation, "blogTranslation")
            .select([
              "blogTranslation.id AS id",
              "blogTranslation.translation AS translation",
            ])
            .where(
              "blogTranslation.translatable_type = 'Blog' AND blogTranslation.translatable_id = :blogId",
              { blogId }
            )
            .andWhere("blogTranslation.language_code = :langCode", {
              langCode: lang_code,
            })
            .getRawOne();
          this.utilityService.parseJSONFields(translatedBlog);

          if (translatedBlog?.id) result = translatedBlog;
          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.ONE_DAY,
          });
        }
      }

      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getChildBlogsByParentId(blogId: number) {
    try {
      if (blogId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.CHILD_BLOGS}:${ASSISTED_KEYS.PARENT_BLOG_ID}#${blogId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getChildBlogsByParentId.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getChildBlogsByParentId.name);

          const childBlogs = await getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select([
              "blog.id AS id",
              "blog.title AS title",
              "blog.description AS description",
              "slug.slug AS slug",
              "media.name AS banner",
            ])
            .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
            .leftJoin(
              "blog.media",
              "media",
              "media.entity_type = 'Blog' and media.purpose = 'blog_banner'"
            )
            .where("blog.parent_id = :blogId", { blogId })
            .limit(8)
            .getRawMany();
          await redisClient.set(
            `${REDIS_KEYS.CHILD_BLOGS}:${ASSISTED_KEYS.PARENT_BLOG_ID}#${blogId}`,
            JSON.stringify(childBlogs),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
          return childBlogs;
        }
      }
      throw new InternalException({ message: "Blog id not provided" });
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getBlogListing(pageOptionsDto: PageOptionsDto) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.getBlogListing.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.BLOG, this.getBlogListing.name);

        let blogListing = getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id AS id",
            "blog.title AS title",
            "blog.description AS description",
            //"slug.slug AS slug",
            "blog.author_id AS author_id",
            "blog.blog_faq AS blog_faq",
            "blog.author_type AS author_type",
            //"banner.name AS banner_name",
            "blog.type AS type",
            "blog.created_at AS created_at",
            "blog.updated_at AS updated_at",
            "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title, 'type', blog.author_type) AS author",
            "JSON_OBJECT('id',doctor.id,'slug',docSlug.slug,'first_name', doctor.first_name, 'last_name', doctor.last_name,  'gender', doctor.gender) AS doctor",
            "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category",
          ])
          //.leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
          .leftJoin("blog.employee", "employee")
          .leftJoin(Doctor, "doctor", "blog.reviewed_by = doctor.id")
          .leftJoin(
            "doctor.slug",
            "docSlug",
            "docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            "blog.categorizable",
            "categorizable",
            "categorizable.categorizable_type='Blog'"
          )
          // .leftJoin(
          //   "blog.media",
          //   "banner",
          //   "banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
          // )
          .leftJoin("categorizable.category", "category")
          .innerJoin(
            "category.slug",
            "category_slug",
            "category_slug.sluggable_type = 'Category'"
          );
        // .leftJoin(
        //   "doctor.media",
        //   "media",
        //   "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
        // );

        let blogs = await blogListing
          .where("blog.status_id = 1")
          .groupBy("blog.id")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .orderBy("blog.created_at", "DESC")
          .getRawMany();

        blogs.forEach((blog) => this.utilityService.parseJSONFields(blog));

        const total = await blogListing.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        const result = new PageDto(blogs, pageMetaDto);

        await redisClient.set(
          `${REDIS_KEYS.BLOG_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );

        return result;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getLatestUpdatedBlogs(pageOptionsDto: PageOptionsDto) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_LISTING_UPDATED}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.getLatestUpdatedBlogs.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.BLOG, this.getLatestUpdatedBlogs.name);

        let blogListing = getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id AS id",
            "blog.title AS title",
            "blog.description AS description",
            "blog.author_id AS author_id",
            "blog.author_type AS author_type",
            "blog.blog_faq AS blog_faq",
            "blog.type AS type",
            "blog.created_at AS created_at",
            "blog.updated_at AS updated_at",
            "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title, 'type', blog.author_type) AS author",
            "JSON_OBJECT('id', doctor.id, 'slug', docSlug.slug, 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'gender', doctor.gender) AS doctor",
            "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category",
          ])
          .leftJoin("blog.employee", "employee")
          .leftJoin(Doctor, "doctor", "blog.reviewed_by = doctor.id")
          .leftJoin("doctor.slug", "docSlug", "docSlug.sluggable_type = 'Doctor'")
          .leftJoin("blog.categorizable", "categorizable", "categorizable.categorizable_type='Blog'")
          .leftJoin("categorizable.category", "category")
          .innerJoin("category.slug", "category_slug", "category_slug.sluggable_type = 'Category'")
          .where("blog.status_id = 1")
          .groupBy("blog.id")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .orderBy("blog.updated_at", "DESC") // Order by latest updated
          .getRawMany();

        // Assign result to `blogs`
        const blogs = await blogListing;

        // Ensure `blogs` is defined before using it
        if (blogs && blogs.length > 0) {
          blogs.forEach((blog) => this.utilityService.parseJSONFields(blog));
        }

        const total = blogs.length;
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        const result = new PageDto(blogs, pageMetaDto);

        await redisClient.set(
          `${REDIS_KEYS.BLOG_LISTING_UPDATED}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );

        return result;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getMostViewedBlogs(pageOptionsDto: PageOptionsDto) {
    try {
        const cacheResults = await redisClient.get(
            `${REDIS_KEYS.BLOG_LISTING_MOST_VIEWED}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`
        );

        if (cacheResults) {
            logCacheHit(ENTITY.BLOG, this.getMostViewedBlogs.name);
            return JSON.parse(cacheResults);
        } else {
            logCacheMiss(ENTITY.BLOG, this.getMostViewedBlogs.name);

            let blogListing = getQueryManager()
                .createQueryBuilder(Blog, "blog")
                .select([
                    "blog.id AS id",
                    "blog.title AS title",
                    "blog.description AS description",
                    "blog.author_id AS author_id",
                    "blog.author_type AS author_type",
                    "blog.blog_faq AS blog_faq",
                    "blog.type AS type",
                    "blog.created_at AS created_at",
                    "blog.updated_at AS updated_at",
                    "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title, 'type', blog.author_type) AS author",
                    "JSON_OBJECT('id', doctor.id, 'slug', docSlug.slug, 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'gender', doctor.gender) AS doctor",
                    "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category",
                ])
                .leftJoin("blog.employee", "employee")
                .leftJoin(Doctor, "doctor", "blog.reviewed_by = doctor.id")
                .leftJoin("doctor.slug", "docSlug", "docSlug.sluggable_type = 'Doctor'")
                .leftJoin("blog.categorizable", "categorizable", "categorizable.categorizable_type='Blog'")
                .leftJoin("categorizable.category", "category")
                .innerJoin("category.slug", "category_slug", "category_slug.sluggable_type = 'Category'")
                .where("blog.status_id = 1")
                .groupBy("blog.id")
                .offset(pageOptionsDto?.skip)
                .limit(pageOptionsDto?.perPage)
                .orderBy("blog.created_at", "DESC") // Get latest blogs first
                .getRawMany();

            const blogs = await blogListing;

            if (blogs && blogs.length > 0) {
                blogs.forEach((blog) => this.utilityService.parseJSONFields(blog));
            }

            // Fetch and append view counts for each blog
            for (const blog of blogs) {
                const viewData = await this.utilityRepo.getViewCount(
                    blog.id,
                    "Blog",
                    "VIEW",
                    null
                );
                blog.views_count = viewData?.view_count || 0;
            }

            // Sort by views_count descending after fetching
            blogs.sort((a, b) => b.views_count - a.views_count);

            const total = blogs.length;
            const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
            const result = new PageDto(blogs, pageMetaDto);

            await redisClient.set(
                `${REDIS_KEYS.BLOG_LISTING_MOST_VIEWED}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
                JSON.stringify(result),
                {
                    EX: EXPIRY.ONE_DAY,
                }
            );

            return result;
        }
    } catch (err: any) {
        handleDbException(err);
    }
}

  async blogRss() {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.HOME_PAGE}:${REDIS_KEYS.BLOG_LISTING}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.blogRss.name);

        return JSON.parse(cacheResults);
      } else {
        const blogRss = await getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id AS id",
            "blog.title AS title",
            "blog.description AS description",
            "blog.body AS body",
            "blog.blog_faq AS blog_faq",
            "slug.slug AS slug",
            "blog.created_at AS created_at",
            "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category",
          ])
          .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
          .leftJoin(
            "blog.categorizable",
            "categorizable",
            "categorizable.categorizable_type='Blog'"
          )
          .leftJoin("categorizable.category", "category")
          .innerJoin(
            "category.slug",
            "category_slug",
            "category_slug.sluggable_type = 'Category'"
          )
          .where("blog.status_id = 1")
          .groupBy("blog.id")
          .limit(10)
          .orderBy("blog.created_at", "DESC")
          .getRawMany();

        blogRss.forEach((blog) => this.utilityService.parseJSONFields(blog));

        await redisClient.set(
          `${REDIS_KEYS.HOME_PAGE}:${REDIS_KEYS.BLOG_LISTING}`,
          JSON.stringify(blogRss),
          { EX: EXPIRY.TWO_DAYS }
        );

        return blogRss;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getBlogAuthor(employeeId: number) {
    try {
      const employee = await getQueryManager()
        .createQueryBuilder(Employee, "employee")
        .select(
          "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author"
        )
        .where("employee.id = :employeeId", { employeeId })
        .getRawOne();
      this.utilityService.parseJSONFields(employee);
      return employee;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getBlogTags(blogId: number) {
    try {
      const tags = await getQueryManager()
        .createQueryBuilder(Taggable, "taggable")
        .select(
          "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag"
        )
        .leftJoin("taggable.tag", "tag")
        .where(
          "taggable.taggable_id = :blogId AND taggable.taggable_type ='Blog'",
          { blogId }
        )
        .getRawOne();
      this.utilityService.parseJSONFields(tags);
      return tags;
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default BlogRepository;
