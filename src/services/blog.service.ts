import _ from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import { Page, Blog, Translation } from "../entity";
import { PageOptionsDto } from "../dtos";
import { NotFound } from "../exceptions";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { getCanonicalUrl } from "../utils/canonical.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import { convertYearToNumber, getFaqByTagIds } from "../utils/index.util";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import LooseObject from "../types/LooseObject";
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

  async blogListing(xPublicUrl: string, pageOptionsDto: PageOptionsDto) {
    try {
      const blogs = await this.blogRepo.getBlogListing(pageOptionsDto);

      const resultedBlogs = await Promise.all(
        blogs.data.map(async (blog) => {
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
              full_name: `${blog?.author.first_name} ${blog?.author.last_name}`,
              title: blog?.author.title,
              type: blog?.author_type,
            },
            medical_reviewer: {
              full_name: blog?.doctor.first_name
                ? `${blog?.doctor.first_name} ${blog?.doctor.last_name}`
                : null,
              url: blog?.doctor?.slug ? `/doctor/${blog.doctor.slug}` : null,
              gender: blog?.doctor.gender,
              display_picture: blog?.doctor.doctor_image
                ? {
                    url: getImageUrl(blog.doctor.doctor_image),
                    alt_text: `${blog?.doctor?.first_name}'s image`,
                  }
                : {
                    url: null,
                    alt_text: `Medical Reviewer's Display Picture`,
                  },
            },
            categories: _.map(blog.category, "name"),
            created_at: this.getLastAnsweredAttribute(
              new Date(blog.created_at)
            ),
          };
        })
      );
      return {
        blogs: resultedBlogs,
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
          Blogs: "/blogs",
        },
        canonical_url: getCanonicalUrl(xPublicUrl),
        meta_data: blogs.meta,
      };
    } catch (error) {
      throw error;
    }
  }

  async blogPage(
    lang_code: string = "en",
    customPage: Page | undefined,
    xPublicUrl: string,
    blogSlug: string
  ) {
    try {
      let result;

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
        blog.categories = blog.categories.filter(
          (category: { id: number }) => category.id !== null
        );
        blog.category_ids = _.map(blog.categories, "id");

        blog.tag = blog?.tag.filter((tag) => tag.tag_id != null);
        blog.tag = _.uniqBy(
          blog?.tag,
          (obj: { tag_id: number; tag: string; type: string; id: number }) =>
            obj.tag
        ).map((tag) => {
          return {
            id: tag.id,
            tag: tag.tag,
            type: tag.type,
          };
        });

        if (blog?.doctor) {
          blog.doctor.educations = _.uniqBy(
            blog.doctor?.educations,
            (obj: {
              field_of_study: string;
              course: string;
              college: string;
              graduation_year: string;
            }) => obj.course
          );

          for (const education of blog?.doctor?.educations) {
            education.graduation_year = convertYearToNumber(
              education?.graduation_year
            );
          }
        }

        let blogTitle: string = blog?.title;
        let blogDescription: string = blog?.description;
        let blogBody: string = blog?.body;

        const translatedBlog: Translation | null | undefined =
          await this.blogRepo.getTranslatedBlogById(blog.id, lang_code);

        if (translatedBlog?.translation) {
          blogTitle = translatedBlog.translation.title;
          blogDescription = translatedBlog.translation.description;
          blogBody = translatedBlog.translation.body;
        }

        const blogPage = {
          name: blog.name,
          url: `/blog/${blog.slug}`,
          title: blogTitle,
          category_id: blog.categories?.[0]?.id || null,
          description: blogDescription,
          banner: {
            url: getImageUrl(blog?.banner_name),
            alt_text: `Blog Banner Image`,
          },
          author: {
            full_name: `${blog?.author?.first_name} ${blog?.author?.last_name}`,
            title: blog?.author?.title,
          },
          medical_reviewer: {
            full_name: blog?.doctor?.first_name
              ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
              : null,
            url: blog?.doctor?.slug ? `/doctor/${blog?.doctor?.slug}` : null,
            educations:
              blog?.doctor?.educations[0]?.course ||
              blog?.doctor?.educations[0]?.college ||
              blog?.doctor?.educations[0]?.year
                ? blog?.doctor?.educations
                : [],
            display_picture: blog?.doctor?.doctor_image
              ? {
                  url: getImageUrl(
                    blog.doctor.doctor_image,
                    "doctor_profile_desktop"
                  ),
                  alt_text: `${blog?.doctor?.first_name}'s image`,
                }
              : {
                  url: null,
                  alt_text: `Medical Reviewer's Display Picture`,
                },
            bio: await this.docService.getDoctorBioById(blog?.doctor_id),
          },
          last_edit: this.getLastEditAttribute(
            new Date(blog.updated_at),
            new Date(blog.created_at)
          ),
          category: _.map(blog.categories, "name"),
          body: blogBody,
          views_count: blog?.view_count,
        };

        const internalLinkings = await Promise.all([
          this.getHospitalLinks(blog?.category_ids),
          this.getDoctorLinks(blog?.category_ids),
        ]);

        result = {
          blog: blogPage,
          title: blog?.title,
          description: blog?.description,
          breadcrumbs: {
            Home: "/",
            Blogs: "/blogs",
            [blog.title]: customPage?.url,
          },
          canonical_url: getCanonicalUrl(xPublicUrl),
          keywords: customPage?.meta_data["keywords"]?.join() || "",
          isLeadFormDisabled: blog.meta_data?.isLeadFormDisabled,
          leadTemplates: await this.getLeadTemplates(blog),
          lead_form_source: {
            category_id: blog?.category_ids?.[0] || null,
          },
          parent_child_blogs: await this.getParentChildBlogs(blog),
          related_faqs: await this.getRelatedFaqs(blog),
          related_questions: await this.getRelatedQuestions(blog),
          related_cost_pages: await this.getRelatedCostPages(
            blog?.category_ids
          ),
          internal_linkings: internalLinkings,
        };

        await redisClient.set(
          `${REDIS_KEYS.BLOG_PAGE}:${ASSISTED_KEYS.BLOG_SLUG}#${blogSlug}:${ASSISTED_KEYS.BLOG_LANG}#${lang_code}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );
        return result;
      }
    } catch (err) {
      throw err;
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

        result.label = `Top ${
          Object.keys(result.links).length
        } Related Category Doctors in Cities`;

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

        result.label = `Top ${
          Object.keys(result.links).length
        } Related Category Hospitals in Cities`;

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
                let author;

                if (question.top_answer[0].author_type === "Employee") {
                  author = await this.employeeRepo.getEmployeeById(
                    question.top_answer[0].author_id
                  );
                } else {
                  author = await this.docRepo.getDoctorById(
                    question.top_answer[0].author_id
                  );
                }
                console.log(author);

                return {
                  body: question?.question_body,
                  slug: question?.question_slug,
                  meta_text:
                    question?.patient_age && question.patient_gender
                      ? `${question?.patient_gender} | ${question?.patient_age}`
                      : null,
                  updated_at: this.getLastAnsweredAttribute(
                    new Date(question.updated_at)
                  ),

                  top_answer: {
                    body: question?.top_answer[0]?.body,
                    author: {
                      author_type: question?.top_answer[0]?.author_type,
                      full_name: `${question?.top_answer[0]?.title_name} ${question?.top_answer[0]?.first_name} ${question?.top_answer[0]?.last_name}`,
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
                EX: EXPIRY.FIVE_DAYS,
              }
            );
          } else {
            await redisClient.set(
              `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog.category_ids}`,
              JSON.stringify(relatedQuestions),
              {
                EX: EXPIRY.FIVE_DAYS,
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

          result.label = `Top ${
            Object.keys(result.links).length
          } Related Category Cost in country`;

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
          label: string;
          description: string;
          url: string;
          banner: {
            url: string | null;
            alt_text: string;
          };
          slug: string;
        }[] = [
          {
            label: "",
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
        blogs = blogs.slice(0, 8);

        for (let i = 0; i < blogs.length; i++) {
          resultedBlogs[i] = {
            label: blogs[i].title,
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

  getLastAnsweredAttribute(updated_at: Date) {
    try {
      const monthNames: string[] = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "June",
        "July",
        "Aug",
        "Sept",
        "Oct",
        "Nov",
        "Dec",
      ];

      if (updated_at?.getDate() === 1)
        return `${updated_at?.getDate()}st ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else if (updated_at?.getDate() === 2)
        return `${updated_at?.getDate()}nd ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else if (updated_at?.getDate() === 3)
        return `${updated_at?.getDate()}rd ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else
        return `${updated_at?.getDate()}th ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
    } catch (error) {
      throw error;
    }
  }

  getLastEditAttribute(updated_at: Date, created_at: Date) {
    try {
      const monthNames: string[] = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "June",
        "July",
        "Aug",
        "Sept",
        "Oct",
        "Nov",
        "Dec",
      ];

      if (updated_at?.valueOf() > created_at?.valueOf()) {
        if (updated_at?.getDate() === 1)
          return `Updated on ${updated_at?.getDate()}st, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
        else if (updated_at?.getDate() === 2)
          return `Updated on ${updated_at?.getDate()}nd, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
        else if (updated_at?.getDate() === 3)
          return `Updated on ${updated_at?.getDate()}rd, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
        else
          return `Updated on ${updated_at?.getDate()}th, ${
            monthNames[updated_at?.getMonth()]
          }'${updated_at?.getFullYear() % 100}`;
      } else {
        if (created_at?.getDate() === 1)
          return `Created on ${created_at?.getDate()}st, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
        else if (created_at?.getDate() === 2)
          return `Created on ${created_at?.getDate()}nd, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
        else if (created_at?.getDate() === 3)
          return `Created on ${created_at?.getDate()}rd, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
        else
          return `Created on ${created_at?.getDate()}th, ${
            monthNames[created_at?.getMonth()]
          }'${created_at?.getFullYear() % 100}`;
      }
    } catch (error) {
      throw error;
    }
  }
}

export default BlogService;
