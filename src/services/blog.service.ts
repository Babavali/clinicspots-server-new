import _ from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import { Page, Blog } from "../entity";
import { PageOptionsDto } from "../dtos";
import { NotFound } from "../exceptions";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { getCanonicalUrl } from "../utils/canonical.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import {
  convertYearToNumber,
  formatDate,
  getFaqByTagIds,
} from "../utils/index.util";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import LooseObject from "../types/LooseObject";
import { VIEWS_TYPE } from "../utils/enums/viewsType.enum";
import config from "../config";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { BlogTranslation } from "../entity/blogTranslation";
class BlogService {
  protected blogRepo = container.cradle.blogRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected docService = container.cradle.doctorService;
  protected quesAnsRepo = container.cradle.quesAnsRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected countryRepo = container.cradle.countryRepository;
  protected specRepo = container.cradle.specializationRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected employeeRepo = container.cradle.employeeRepo;
  protected docRepo = container.cradle.doctorRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected utilityRepo = container.cradle.utilityRepository;
  protected utilityService = container.cradle.utilityService;

  async blogListing(
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto,
    deviceType: string
  ) {
    try {
      // Fetch latest created blogs
      const blogs = await this.blogRepo.getBlogListing(pageOptionsDto);

      // Fetch latest updated blogs
      const latestUpdatedBlogs = await this.blogRepo.getLatestUpdatedBlogs(pageOptionsDto);

      // Fetch most viewed blogs
      const mostViewedBlogs = await this.blogRepo.getMostViewedBlogs(pageOptionsDto);

    

      const formatBlogData = async (blogsData) => {
        return await Promise.all(
          blogsData.data.map(async (blog) => {
            blog.category = _.uniqBy(
              blog.category,
              (obj: { name: string; slug: string; id: number }) => obj.name
            ).map((category) => ({
              name: category.name,
              slug: category.slug,
              id: category.id,
            }));

            const viewCount = await this.utilityRepo.getViewCount(
              blog.id,
              ENTITY.BLOG,
              VIEWS_TYPE.VIEW,
              null
            );
            blog.banner_name = (
              await this.utilityRepo.getMediaByEntity(
                blog.id,
                "Blog",
                "blog_banner"
              )
            )?.media;
            blog.doctor.doctor_image = (
              await this.utilityRepo.getMediaByEntity(
                blog.doctor.id,
                "Doctor",
                "display_picture"
              )
            )?.media;
            blog.slug = (
              await this.utilityRepo.getSlugByEntity(blog.id, "Blog")
            )?.slug;
            return {
              url: `/blog/${blog.slug}`,
              title: blog.title,
              description: blog.description,
              banner: blog?.banner_name
                ? {
                    url: getImageUrl(blog?.banner_name) || null,
                    alt_text: `Blog Banner Image`,
                  }
                : {
                    url: null,
                    alt_text: `Blog Banner Image`,
                  },
              author: {
                full_name:
                  `${blog?.author.first_name} ${blog?.author.last_name}`.trim(),
                title: blog?.author.title,
                type: blog?.author_type,
              },
              medical_reviewer: {
                full_name: blog?.doctor.first_name
                  ? `${blog?.doctor.first_name} ${blog?.doctor.last_name}`.trim()
                  : null,
                url: blog?.doctor?.slug ? `/doctor/${blog.doctor.slug}` : null,
                gender: blog?.doctor.gender,
                display_picture: blog?.doctor.doctor_image
                  ? {
                      url: getImageUrl(
                        blog.doctor.doctor_image,
                        "profile_image",
                        deviceType
                      ),
                      alt_text: `${blog?.doctor?.first_name}'s image`,
                    }
                  : {
                      url: null,
                      alt_text: `Medical Reviewer's Display Picture`,
                    },
              },
              categories: blog.category,
              created_at: formatDate(new Date(blog.created_at)),
              updated_at: formatDate(new Date(blog.updated_at)),
              views_count: viewCount?.view_count || 0,
            };
          })
        );
      };

      const resultedBlogs = await formatBlogData(blogs);
      const resultedLatestUpdatedBlogs = await formatBlogData(latestUpdatedBlogs);
      const resultedMostViewedBlogs = await formatBlogData(mostViewedBlogs);

      const topThreeMostViewedBlogs = resultedMostViewedBlogs.slice(0, 3);

      return {
        blogs: resultedBlogs, // Latest created
        latestUpdated: resultedLatestUpdatedBlogs, // Latest updated
        mostViewed: topThreeMostViewedBlogs, // Most viewed
        title:
          "ClinicSpots Blogs - Read Medical Related Services, Treatments & know the Costs",
        description:
          "Find articles related to medical surgeries around the world, descriptions of treatments and services, statistics and costs.",
        page_heading:
          "ClinicSpots Blogs - Read Medical Related Services, Treatments & know the Costs",
        page_description:
          "Find articles related to medical surgeries in India, descriptions of treatments and services, statistics and costs.",
        breadcrumbs: {
          Home: "/",
          Blogs: "/blog",
        },
        canonical_url: getCanonicalUrl(xPublicUrl, "", pageOptionsDto),
        meta_data: blogs.meta,
        robots: this.robots(blogs.data.length),
      };
    } catch (error) {
      throw error;
    }
  }

  robots(_length: number): string {
    if (config.env.node_env !== "production") {
      return "nofollow, noindex";
    }
    // if (length < 4) {
    //   return "nofollow, noindex";
    // }

    return "follow, index";
  }

  async blogPage(
    lang_code: string,
    customPage: Page | undefined,
    xPublicUrl: string,
    blogSlug: string,
    deviceType: string
  ) {
    try {
      let result;
      const blog = await this.slugRepo.getEntityBySlug(blogSlug);
      if (
        ["ar", "de", "ru", "tr", "bn", "hi", "fr", "te", "ta", "es"].includes(
          lang_code
        )
      ) {
        const translation = await this.blogRepo.getTranslatedBlogById(
          blog?.sluggable_id,
          lang_code
        );
        result = translation?.translation;
        if (result) {
          result.is_translated = true;
          result.canonical_url = getCanonicalUrl(xPublicUrl, lang_code);
        }
      }
      if (!result) {
        if (blog) {
          await this.utilityService.updateViewCountInRedisCache(
            blog.sluggable_id,
            ENTITY.BLOG,
            VIEWS_TYPE.VIEW,
            xPublicUrl
          );
        }

        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.BLOG_PAGE}:${ASSISTED_KEYS.BLOG_SLUG}#${blogSlug}:${ASSISTED_KEYS.BLOG_LANG}#${lang_code}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.blogPage.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.blogPage.name);

          let blog = await this.blogRepo.getBlogBySlug(blogSlug);
          /**
           * If Blog not found then maybe it's deleted and redirected
           * to another Page. So, we will find into custom pages table
           */
          if (!blog?.id && customPage?.id) {
            blog = await this.blogRepo.getRedirectedBlogByCustomPage(
              customPage.id
            );
          }

          /**
           * If we neither find blog in blogs nor in custom pages
           */
          if (!blog?.id) {
            throw new NotFound({ message: "Page not found" });
          }
          blog.slug = blogSlug;
          blog.banner_name = (
            await this.utilityRepo.getMediaByEntity(
              blog.id,
              "Blog",
              "blog_banner"
            )
          )?.media;
          blog.doctor.doctor_image = (
            await this.utilityRepo.getMediaByEntity(
              blog.doctor.id,
              "Doctor",
              "display_picture"
            )
          )?.media;
          blog.tag = (await this.blogRepo.getBlogTags(blog.id))?.tag;
          blog.author = (
            await this.blogRepo.getBlogAuthor(blog.author_id)
          )?.author;
          blog.categories = _.uniqBy(
            blog?.categories,
            (obj: { name: string; slug: string; id: number }) => obj.name
          ).map((category) => {
            return {
              id: category.id,
              name: category.name,
              slug: category.slug,
            };
          });
          blog.categories = blog.categories?.filter(
            (category: { id: number }) => category.id !== null
          );
          blog.category_ids = _.map(blog.categories, "id");

          // Convert blog.tag to an array and filter out null entries
          blog.tag = (Array.isArray(blog?.tag) ? blog.tag : []).filter(
            (tag) => tag?.tag_id !== null
          );

          // Apply _.uniqBy to get unique tags by tag name
          blog.tag = _.uniqBy(
            blog?.tag || [],
            (obj: { id: number; tag: string; type: string; tag_id: number }) =>
              obj?.tag
          )
            .map((tag) => {
              // Check if tag is an object before accessing its properties
              if (typeof tag === "object") {
                // Return a modified tag object without the 'tag_id' property
                return {
                  id: tag.id,
                  tag: tag.tag,
                  type: tag.type,
                };
              }
              // Return null if the tag is not valid
              return null;
            })
            .filter((tag) => tag !== null); // Filter out null entries

          if (typeof blog?.doctor === "object") {
            blog.doctor.educations = _.uniqBy(
              blog.doctor?.educations || [], // Ensure educations is an array
              (obj: {
                college: string;
                course: string;
                graduation_year: string;
              }) => obj.course
            );

            // Iterate over educations to convert graduation_year to number
            for (const education of blog.doctor?.educations || []) {
              // Check if education is an object before accessing its properties
              if (typeof education === "object" && education.graduation_year) {
                // Convert graduation_year to number
                education.graduation_year = convertYearToNumber(
                  education.graduation_year
                );
              }
            }
          }
          const blogPage = {
            id: blog.id,
            name: blog.name,
            url: `/blog/${blog.slug}`,
            title: blog.title,
            category_id: blog.categories?.[0]?.id || null,
            body: blog.body,
            description: blog.description,
            banner: {
              url: getImageUrl(blog?.banner_name),
              alt_text: `Blog Banner Image`,
            },
            blog_faq: blog.blog_faq, 
            author: {
              full_name:
                `${blog?.author?.first_name} ${blog?.author?.last_name}`.trim(),
              title: blog?.author?.title,
            },
            medical_reviewer: {
              full_name: blog?.doctor?.first_name
                ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`.trim()
                : null,
              url: blog?.doctor?.slug ? `/doctor/${blog?.doctor?.slug}` : null,
              educations:
                blog?.doctor?.educations?.length &&
                blog.doctor.educations.length > 0
                  ? blog.doctor.educations[0].course ||
                    blog.doctor.educations[0].college ||
                    blog.doctor.educations[0].year
                    ? blog.doctor.educations
                    : []
                  : [],
              display_picture: blog?.doctor?.doctor_image
                ? {
                    url: getImageUrl(
                      blog.doctor.doctor_image,
                      "doctor_profile",
                      deviceType
                    ),
                    alt_text: `${blog?.doctor?.first_name}'s image`,
                  }
                : {
                    url: null,
                    alt_text: `Medical Reviewer's Display Picture`,
                  },
              bio: await this.docService.getDoctorBioById(blog?.doctor_id),
            },
            last_edit: formatDate(new Date(blog.updated_at)),
            published_on:
              blog.published_on !== null
                ? formatDate(new Date(blog.published_on))
                : formatDate(new Date(blog.created_at)),
            category: _.map(blog.categories, "name"),
            views_count:
              (
                await this.utilityRepo.getViewCount(
                  blog.id,
                  ENTITY.BLOG,
                  VIEWS_TYPE.VIEW,
                  null
                )
              ).view_count || 0,
          };

          // if (lang_code !== "en") {
          //   const translatedBlog = await this.blogRepo.getTranslatedBlogById(
          //     blog.id,
          //     lang_code
          //   );

          //   if (translatedBlog?.translation) {
          //     blogPage.title = translatedBlog.translation.title;
          //     blogPage.description = translatedBlog.translation.description;
          //     blogPage.body = translatedBlog.translation.body;
          //   }
          // }

          const internalLinkings = await Promise.all([
            this.getHospitalLinks(blog?.category_ids),
            this.getDoctorLinks(blog?.category_ids),
          ]);

          result = {
            blog: blogPage,
            title: customPage?.meta_data?.title
              ? customPage.meta_data.title
              : customPage?.title,
            description: customPage?.meta_data?.description
              ? customPage.meta_data.description
              : customPage?.description,
            breadcrumbs: {
              Home: "/",
              Blogs: "/blog",
              [blog.title]: customPage?.url,
            },
            canonical_url: getCanonicalUrl(xPublicUrl),
            keywords: customPage?.meta_data["keywords"]?.join() || "",
            isLeadFormDisabled: blog.meta_data?.isLeadFormDisabled,
            leadTemplates: await this.getLeadTemplates(blog),
            lead_form_source: {
              category_id: blog?.category_ids?.[0] || null,
              specialization_id: null,
              service_id: null,
            },
            parent_child_blogs: await this.getParentChildBlogs(blog),
            related_faqs: await this.getRelatedFaqs(blog),
            related_questions: await this.getRelatedQuestions(blog),
            related_cost_pages: await this.getRelatedCostPages(
              blog?.category_ids
            ),
            internal_linkings: internalLinkings,
            is_translated: await this.getIsBlogTranslated(blog?.id),
          };
        }
        await redisClient.set(
          `${REDIS_KEYS.BLOG_PAGE}:${ASSISTED_KEYS.BLOG_SLUG}#${blogSlug}:${ASSISTED_KEYS.BLOG_LANG}#${lang_code}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );
        // if ((await this.getIsBlogTranslated(result.blog.id)) === false) {
        //   await this.utilityService.insertUrlToTranslateInRedisCache(
        //     xPublicUrl,
        //     ENTITY.BLOG
        //   );
        // }
      }
      return result;
    } catch (err) {
      throw err;
    }
  }

  async getIsBlogTranslated(blogId: number | undefined) {
    try {
      if (blogId) {
        const blog = await freegetQueryManager()
          .createQueryBuilder(BlogTranslation, "blogTranslation")
          .select("blogTranslation.id AS id")
          .where(
            "blogTranslation.translatable_id = :blogId AND blogTranslation.translatable_type = 'Blog'",
            { blogId }
          )
          .getRawOne();

        if (blog) {
          return true;
        } else {
          return false;
        }
      } else {
        return false;
      }
    } catch (error) {
      throw error;
    }
  }

  async getDoctorLinks(categoryIds: number[]) {
    try {
      let result = {
        label: "",
        links: {},
      };

      if (categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.BLOG_INTERNAL_LINKINGS}:${ASSISTED_KEYS.DOCTOR_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getDoctorLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getDoctorLinks.name);
        }

        const specializations =
          await this.categoryRepo.getSpecializationsByCategoryId(
            categoryIds[0]
          );

        let index = 0;

        while (true) {
          const spec = specializations?.[index];

          if (spec) {
            const topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                COUNTRY_ID.INDIA,
                null,
                spec.id
              );

            for (let index = 0; index < topCities.length; index++) {
              const city = topCities[index];
              if (city)
                result.links[
                  `${spec.name} in ${_.capitalize(city.name)}`
                ] = `/${spec.slug}/${city.slug}`;
              if (Object.keys(result.links).length >= 10) break;
            }

            if (Object.keys(result.links).length >= 10) break;

            index++;
          } else {
            break;
          }
        }

        result.label = `Top Related Speciality Doctors In Other Cities`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getHospitalLinks(categoryIds: number[]) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.BLOG_INTERNAL_LINKINGS}:${ASSISTED_KEYS.HOSPITAL_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getHospitalLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getHospitalLinks.name);
        }

        const category = await this.categoryRepo.getCategoryById(
          categoryIds[0]
        );

        const topCities =
          await this.countryRepo.getTopCitiesHavingFacilitiesByCountryId(
            FACILITY_TYPE.HOSPITAL,
            COUNTRY_ID.INDIA, // default to India for now
            category?.id
          );

        if (topCities.length > 0) {
          for (let i = 0; i < topCities.length; i++) {
            const city = topCities[i];

            if (category?.id && city?.id) {
              result.links[
                `${category.name} Hospitals in ${_.capitalize(city.name)}`
              ] = `/hospitals/${category.slug}/${city.slug}`;
            }
          }
        }

        result.label = `${category?.name} Hospitals In Other Cities`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedFaqs(blog: Blog & { tag: { id: number } }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.RELATED_FAQS}:${ASSISTED_KEYS.BLOG_ID}#${blog.id}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.getRelatedFaqs.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.BLOG, this.getRelatedFaqs.name);

        let result: {
          label: string;
          data: { question: string; answer: string }[];
        } = {
          label: "Related Frequently Asked Questions",
          data: [],
        };

        if (blog.meta_data?.faqs) {
          const faqIds = _.map(blog.meta_data.faqs, "id");
          const Faqs: {
            question: string;
            answer: string;
          }[] = await this.blogRepo.getRelatedFaqs(faqIds);

          if (Faqs) {
            const mappedFaqs = Faqs.map((faq) => {
              return {
                question: faq.question,
                answer: faq.answer,
              };
            });

            result.data = Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [];
          }
        }

        const TagIds = _.map(blog?.tag, "id");
        // When custom faqs are less than 8 then we find faqs based on tag ids
        if (result.data.length < 8 && TagIds.length > 0) {
          const faqsByTag = await getFaqByTagIds(TagIds);

          if (faqsByTag) {
            result.data.push(...faqsByTag.slice(0, 8 - result.data.length));
          }
        }

        await redisClient.set(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.RELATED_FAQS}:${ASSISTED_KEYS.BLOG_ID}#${blog.id}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );

        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getLeadTemplates(blog: Blog) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.BLOG_ID}#${blog.id}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.getLeadTemplates.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.BLOG, this.getLeadTemplates.name);

        let result;
        const leadTemplateIds: any = blog.body.match(
          /%##LEAD_FORM=([1-9][0-9]*)##%/g
        );

        const leadTemplateIdArray: any = [];
        if (!leadTemplateIds) result = [];
        else {
          leadTemplateIds?.forEach((leadTemplateId) => {
            const id = leadTemplateId?.match(/\d+/g)?.toString();
            leadTemplateIdArray.push(parseInt(id));
          });
          const leadTemplates: {
            id: number;
            template_data: {};
          }[] = await this.leadRepo.getLeadTemplates(leadTemplateIdArray);

          result = leadTemplates?.map((leadTemplate) => {
            return {
              id: leadTemplate?.id,
              template_data: leadTemplate?.template_data,
            };
          });
        }
        await redisClient.set(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.BLOG_ID}#${blog.id}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );

        return result;
      }
    } catch (err) {
      throw err;
    }
  }

  //comment

  async getRelatedQuestions(blog: {
    category_ids: number[];
    tags: { tag_id: number; tag: string; type: string; id: number }[];
    categories: { name: string; slug: string; id: number }[];
  }) {
    try {
      let relatedQuestions: {
        label: string;
        hub_page_links: { [key: string]: string };
        hub_page_link: string;
        questions: { body: string; slug: string; url: string } | never[];
      } = {
        label: "Question and Answers",
        hub_page_links: {},
        hub_page_link: "/questions/",
        questions: [],
      };
      if (blog.category_ids.length > 0) {
        let cacheResults;

        if (blog.tags?.length > 0) {
          cacheResults = await redisClient.get(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog.category_ids}:${ASSISTED_KEYS.TAGS}#${blog.tags}`
          );
        } else {
          cacheResults = await redisClient.get(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog.category_ids}`
          );
        }

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getRelatedQuestions.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getRelatedQuestions.name);

          const categoryLength: number =
            blog?.categories.length > 4 ? 4 : blog.categories.length;

          if (blog.categories.length > 0) {
            for (let i = 0; i < categoryLength; i++) {
              relatedQuestions.hub_page_links[
                `${blog?.categories[i].name}`
              ] = `/questions/${blog?.categories[i].slug}`;
            }
            relatedQuestions.hub_page_link = `/questions/${
              blog?.categories[categoryLength - 1]?.slug
            }`;

            let questions = await this.quesAnsRepo.getQuestionsByCategoryIds(
              blog?.category_ids,
              5
            );

            /**
             * If number of questions linked with specified category is not equals
             * to required number then we will find questions based on tags next
             */

            if (questions.length < 5 && blog?.tags?.length > 0) {
              const TagIds: number[] = _.map(blog.tags, "id");
              const TaggedQuestions =
                await this.quesAnsRepo.getQuestionsByTagIds(TagIds, 5);
              questions.push(...TaggedQuestions);
            }
            // relatedQuestions.questions = await Promise.all(questions.map(async (question) => {
            const RelatedQuestions = await Promise.all(
              questions.map(async (question) => {
                return {
                  body: question?.question_body,
                  slug: question?.question_slug,
                  meta_text:
                    question?.patient_age && question.patient_gender
                      ? `${question?.patient_gender} | ${question?.patient_age}`
                      : null,
                  updated_at: formatDate(new Date(question.updated_at)),

                  top_answer: {
                    body: question?.top_answer[0]?.body,
                    author: {
                      author_type: question?.top_answer[0]?.author_type,
                      full_name:
                        `${question?.top_answer[0]?.title_name} ${question?.top_answer[0]?.first_name} ${question?.top_answer[0]?.last_name}`.trim(),
                      display_picture: question?.media_name
                        ? {
                            url: getImageUrl(
                              question?.media_name,
                              "doctor_profile_desktop"
                            ),
                            alt_text: `${question?.top_answer[0].title_name} ${question?.top_answer[0].first_name} ${question?.top_answer[0].last_name}'s profile picture`,
                          }
                        : {
                            url: null,
                            alt_text: "Doctor's profile picture",
                          },
                    },
                    url: `/doctor/${question?.top_answer[0]?.slug}`,
                    slug: question?.top_answer[0]?.slug,
                  },
                };
              })
            );
            //@ts-ignore
            relatedQuestions.questions = RelatedQuestions;
          }
          if (blog.tags?.length > 0) {
            await redisClient.set(
              `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog.category_ids}:${ASSISTED_KEYS.TAGS}#${blog.tags}`,
              JSON.stringify(relatedQuestions),
              {
                EX: EXPIRY.TWO_DAYS,
              }
            );
          } else {
            await redisClient.set(
              `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog.category_ids}`,
              JSON.stringify(relatedQuestions),
              {
                EX: EXPIRY.TWO_DAYS,
              }
            );
          }
        }
      }

      return relatedQuestions;
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedCostPages(categoryIds: number[]) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = { label: "", links: {} };

      if (categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getRelatedCostPages.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getRelatedCostPages.name);

          const serviceIds = await this.categoryRepo.getServiceIdsByCategoryIds(
            categoryIds
          );

          const costPages =
            await this.serviceRepo.getCountryCostPagesByServiceIds(serviceIds);

          costPages.forEach((costPage) => {
            if (costPage)
              result.links[`${costPage.name} - $${costPage.avg}`] =
                costPage.slug;
          });

          result.label = `Cost Of Related Treatments In Country`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });

          return result;
        }
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getParentChildBlogs(blog: { category_ids: number[]; id: number }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.PARENT_CHILD_BLOG}:${ASSISTED_KEYS.BLOG_ID}#${blog.id}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.getParentChildBlogs.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.BLOG, this.getParentChildBlogs.name);

        const resultedBlogs: {
          title: string;
          description: string;
          url: string;
          banner: {
            url: string | null;
            alt_text: string;
          };
          slug: string;
        }[] = [
          {
            title: "",
            description: "",
            url: "",
            banner: {
              url: "",
              alt_text: "",
            },
            slug: "",
          },
        ];

        let blogs: any = [];
        const parentBlog: {
          id: number;
          title: string;
          description: string;
          slug: string;
        }[] = await this.blogRepo.getChildBlogsByParentId(blog.id);

        if (parentBlog.length < 8 && blog?.category_ids.length > 0) {
          let childBlog: {
            id: number;
            title: string;
            description: string;
            slug: string;
          }[] = await this.blogRepo.getRelatedBlogsByCategoryIds(
            blog?.category_ids
          );
          blogs = [...blogs, ...childBlog];
        }

        if (parentBlog.length > 0) blogs = [...blogs, ...parentBlog];
        blogs = Array.from(
          new Map(blogs.map((blog) => [blog.id, blog])).values()
        );
        blogs = blogs.filter((obj) => obj.id !== blog.id);
        blogs = blogs.slice(0, 8);

        for (let i = 0; i < blogs.length; i++) {
          resultedBlogs[i] = {
            title: blogs[i].title,
            description: blogs[i].description,
            url: `/blog/${blogs[i].slug}`,
            banner: {
              url: blogs[i]?.banner ? getImageUrl(blogs[i].banner) : null,
              alt_text: "Blog Banner Image",
            },
            slug: blogs[i].slug,
          };
        }

        await redisClient.set(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.PARENT_CHILD_BLOG}:${ASSISTED_KEYS.BLOG_ID}#${blog.id}`,
          JSON.stringify(resultedBlogs),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );

        return resultedBlogs;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async blogRss() {
    try {
      const blogs = await this.blogRepo.blogRss();
      if (blogs) {
        return await Promise.all(
          blogs.map(async (blog) => {
            blog.category = _.uniqBy(
              blog.category,
              (obj: { name: string; slug: string; id: number }) => obj.name
            ).map((category) => {
              return {
                name: category.name,
                slug: category.slug,
                id: category.id,
              };
            });

            return {
              url: `/blog/${blog.slug}`,
              title: blog.title,
              description: blog.description,
              body: blog.body,
              categories: _.map(blog.category, "name"),
              created_at: formatDate(new Date(blog.created_at)),
            };
          })
        );
      }
    } catch (error) {
      throw error;
    }
  }

  async getBlogsByCategory(
    categorySlug: string,
    pageOptionsDto: PageOptionsDto,
    deviceType: string
  ) {
    try {
      const redisKey = `${REDIS_KEYS.BLOG_BY_CATEGORY}:${ASSISTED_KEYS.CATEGORY_SLUG}#${categorySlug}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.BLOG, this.getBlogsByCategory.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.BLOG, this.getBlogsByCategory.name);

        // Get category by slug
        const category = await this.categoryRepo.getCategoryBySlug(categorySlug);
        if (!category) {
          throw new NotFound({ message: "Category not found" });
        }

        // Get blogs by category
        const { data: blogs, total } = await this.categoryRepo.getBlogsByCategoryIdForListing(
          category.id,
          pageOptionsDto.page,
          pageOptionsDto.perPage
        );

        // Format blog data
        const formattedBlogs = await Promise.all(
          blogs.map(async (blog) => {
            const viewCount = await this.utilityRepo.getViewCount(
              blog.id,
              ENTITY.BLOG,
              VIEWS_TYPE.VIEW,
              null
            );

            return {
              id: blog.id,
              title: blog.title,
              description: blog.description,
              url: blog.url,
              author: {
                full_name: blog.author_type === 'Doctor' 
                  ? `${blog.doctor?.first_name} ${blog.doctor?.last_name}`.trim()
                  : `${blog.author?.first_name} ${blog.author?.last_name}`.trim(),
                title: blog.author_type === 'Doctor' 
                  ? blog.doctor?.title_name 
                  : blog.author?.title,
                type: blog.author_type,
              },
              medical_reviewer: blog.reviewed_by ? {
                full_name: blog.doctor?.first_name
                  ? `${blog.doctor?.first_name} ${blog.doctor?.last_name}`.trim()
                  : null,
                url: blog.doctor?.slug ? `/doctor/${blog.doctor.slug}` : null,
                gender: blog.doctor?.gender,
                display_picture: blog.doctor?.doctor_image
                  ? {
                      url: getImageUrl(
                        blog.doctor.doctor_image,
                        "profile_image",
                        deviceType
                      ),
                      alt_text: `${blog.doctor?.first_name}'s image`,
                    }
                  : {
                      url: null,
                      alt_text: `Medical Reviewer's Display Picture`,
                    },
              } : null,
              categories: blog.categories,
              created_at: formatDate(new Date(blog.created_at)),
              updated_at: formatDate(new Date(blog.updated_at)),
              views_count: viewCount?.view_count || 0,
              banner: blog.banner,
            };
          })
        );

        const result = {
          blogs: formattedBlogs,
          meta: {
            page: pageOptionsDto.page,
            per_page: pageOptionsDto.perPage,
            total,
          },
          title: `${category.name} Blogs - Read Medical Related Articles`,
          description: `Find articles related to ${category.name.toLowerCase()} treatments, procedures, and medical information.`,
          page_heading: `${category.name} Blogs`,
          page_description: `Explore our collection of ${category.name.toLowerCase()} related blogs and articles.`,
          breadcrumbs: {
            Home: "/",
            Blogs: "/blog",
            [category.name]: `/blog/category/${category.slug}`,
          },
        };

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.ONE_DAY,
        });

        return result;
      }
    } catch (error) {
      throw error;
    }
  }
}

export default BlogService;
