import _ from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import { getQueryManager } from "../core/dataLayes/manager";
import { Cost, Page, Service, Blog } from "../entity";
import { PageOptionsDto } from "../dtos";
import { NotFound } from "../exceptions";

import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { getCanonicalUrl } from "../utils/canonical.util";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import { getFaqByTagIds } from "../utils/index.util";
class BlogService {
  protected blogRepo = container.cradle.blogRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected docService = container.cradle.doctorService;
  protected quesAnsRepo = container.cradle.quesAnsRepository;

  async blogListing(
    customPage: Page,
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const blogs = await this.blogRepo.getBlogListing(pageOptionsDto);

      const blogsArray = await Promise.all(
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
            type: blog?.type,
            slug: blog?.slug || null,
            url: `/blog/${blog?.slug}`,
            title: blog?.title,
            description: blog?.description,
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
              full_name: blog?.doctor?.first_name
                ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
                : null,
              url: blog?.doctor?.slug ? `/doctor/${blog?.doctor?.slug}` : null,
              gender: blog?.doctor?.gender,
              experiences: null,

              display_picture: blog?.doctor?.doctor_image
                ? {
                    url: getImageUrl(blog.doctor.doctor_image),
                    alt_text: `${blog?.doctor?.first_name}'s image`,
                  }
                : {
                    url: null,
                    alt_text: `Medical Reviewer's Display Picture`,
                  },
            },

            categories: _.map(blog?.category, "name"),
            created_at: this.getLastAnsweredAttribute(
              new Date(blog?.created_at)
            ),
          };
        })
      );
      return {
        blogs: blogsArray,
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
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        lead_form_source: {
          source: "blogs",
          service: null,
          specialization: null,
        },
        meta_data: blogs.meta,
      };
    } catch (error) {
      throw error;
    }
  }

  async blogPage(
    lang_code: string,
    customPage: Page,
    xPublicUrl: string,
    blogSlug: string
  ) {
    try {
      let blog = await this.blogRepo.getBlogBySlug(blogSlug);

      /**
       * If Blog not found then maybe it's deleted and redirected
       * to another Page. So, we will find into custom pages table
       */
      if (!blog?.id && customPage?.id) {
        blog = await this.blogRepo.getRedirectedBlogByCustomPage(
          customPage?.id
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
          name: category.name,
          slug: category.slug,
          id: category.id,
        };
      });

      blog.categories = blog?.categories?.filter(
        (category) => category.id !== null
      );
      blog.category_ids = _.map(blog?.categories, "id");

      blog.tag = blog?.tag?.filter((tag) => tag.tag_id != null);
      blog.tag = _.uniqBy(
        blog?.tag,
        (obj: { tag_id: number; tag: string; type: string; id: number }) =>
          obj.tag
      ).map((tag) => {
        return {
          tag_id: tag.tag_id,
          tag: tag.tag,
          type: tag.type,
          id: tag.id,
        };
      });

      if (blog?.doctor) {
        blog.doctor.educations = _.uniqBy(
          blog?.doctor?.educations,
          (obj: {
            field_of_study: string;
            course: string;
            college: string;
            graduation_year: string;
          }) => obj.course
        );

        for (const education of blog?.doctor?.educations) {
          education.graduation_year = education?.graduation_year
            ? await this.convertYearToNumber(education?.graduation_year)
            : null;
        }
      }
      let blogTitle: string = blog?.title;
      let blogDescription: string = blog?.description;
      let blogBody: string = blog?.body;
      if (lang_code !== "en") {
        const translatedBlogObj: {
          translation: {
            title: string;
            description: string;
            body: string;
          };
        } | null = await this.blogRepo.getTranslatedBlogById(blog, lang_code);

        if (translatedBlogObj?.translation) {
          blogTitle = translatedBlogObj?.translation?.title;
          blogDescription = translatedBlogObj?.translation?.description;
          blogBody = translatedBlogObj?.translation?.body;
        }
      }

      const blogPage = {
        id: blog?.id,
        name: blog?.name,
        type: blog?.type,
        slug: blog?.slug || null,
        url: `/blog/${blog?.slug}`,
        title: blogTitle,
        category_id: blog?.categories[0]?.id ? blog?.categories[0].id : null,
        description: blogDescription,
        banner: blog?.banner_name
          ? {
              url: getImageUrl(blog.banner_name) || null,
              alt_text: `Blog Banner Image`,
            }
          : {
              url: null,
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
          bio: await this.docService.getDoctorBio(blog?.doctor_id),
        },
        last_edit: this.getLastEditAttribute(
          new Date(blog?.updated_at),
          new Date(blog?.created_at)
        ),
        category: _.map(blog?.categories, "name"),
        body: blogBody,
        views_count: blog?.view_count,
      };

      return {
        blog: blogPage,
        title: blog?.title,
        description: blog?.description,
        breadcrumbs: {
          Home: "/",
          Blogs: "/blogs",
          [blog.title]: customPage.url,
        },
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        keywords: customPage.meta_data["keywords"]?.join() || "",
        isLeadFormDisabled: blog.meta_data?.isLeadFormDisabled,
        leadTemplates: await this.getLeadTemplates(blog),
        // lead_form_source: await this.getLeadFormSource(blog),
        parent_child_blogs: await this.getParentChildBlogs(blog),
        related_faqs: await this.getRelatedFaqs(blog),
        // faqs: await getFaqByTagIds(_.map(blog?.tag, "id")),
        related_facility_listing:
          await this.getCityBasedHospitalLinksByCategoryIds(blog?.category_ids),
        related_doctor_listing: await this.getCityBasedDoctorLinksByCategoryIds(
          blog?.category_ids
        ),
        related_questions: await this.getRelatedQuestions(blog),
        related_cost_pages: await this.getRelatedCostPages(blog),
        // category_based_links: await this.getCategoryLinks(blog?.category_ids),
        // specialization_based_links: await this.specializationBasedLinks(),
        // service_based_links: await this.serviceBasedLinks(blog?.category_ids),
        // top_facilities: await this.getTopFacilities(),
      };
    } catch (err) {
      throw err;
    }
  }

  async convertYearToNumber(year: string) {
    if (year) {
      const base64Year = year?.substring(14);
      return Buffer.from(base64Year, "base64").toString("ascii");
    } else {
      return "";
    }
  }

  async getCityBasedDoctorLinksByCategoryIds(categoryIds: number[]) {
    try {
      let result = {
        label: "Other Searched Cities",
        links: {},
      };

      if (categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.CITY_DOCTOR_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.BLOG,
            this.getCityBasedDoctorLinksByCategoryIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.BLOG,
            this.getCityBasedDoctorLinksByCategoryIds.name
          );
        }

        const specialization: {
          name: string;
          slug: string;
        } = await this.categoryRepo.getSpecializationByCategoryId(
          categoryIds[0]
        );

        // TODO (Count the number of doctors in specailization and then add links)
        result.links = {
          [`${specialization?.name}s in Mumbai`]: `/${specialization?.slug}/mumbai`,
          [`${specialization?.name}s in Delhi`]: `/${specialization?.slug}/delhi`,
          [`${specialization?.name}s in Bangalore`]: `/${specialization?.slug}/bangalore`,
          [`${specialization?.name}s in Chennai`]: `/${specialization?.slug}/chennai`,
          [`${specialization?.name}s in Hyderabad`]: `/${specialization?.slug}/hyderabad`,
          [`${specialization?.name}s in Pune`]: `/${specialization?.slug}/pune`,
          [`${specialization?.name}s in Ahmedabad`]: `/${specialization?.slug}/ahmedabad`,
          [`${specialization?.name}s in Kolkata`]: `/${specialization?.slug}/kolkata`,
          [`${specialization?.name}s in Noida`]: `/${specialization?.slug}/noida`,
          [`${specialization?.name}s in Gurgaon`]: `/${specialization?.slug}/gurgaon`,
        };

        await redisClient.set(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.CITY_DOCTOR_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getCityBasedHospitalLinksByCategoryIds(categoryIds: number[]) {
    try {
      let result = {
        label: "Other Searched Cities",
        links: {},
      };

      if (categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.CITY_HOSPITAL_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.BLOG,
            this.getCityBasedHospitalLinksByCategoryIds.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.BLOG,
            this.getCityBasedHospitalLinksByCategoryIds.name
          );
        }

        const category: {
          id: number;
          name: string;
          slug: string;
        } = await this.categoryRepo.getCategoryById(categoryIds[0]);

        // TODO (Count the number of hospitals in category and then add links)
        result.links = {
          [`${category?.name} Hospitals in Mumbai`]: `/hospitals/${category?.slug}/mumbai`,
          [`${category?.name} Hospitals in Delhi`]: `/hospitals/${category?.slug}/delhi`,
          [`${category?.name} Hospitals in Bangalore`]: `/hospitals/${category?.slug}/bangalore`,
          [`${category?.name} Hospitals in Chennai`]: `/hospitals/${category?.slug}/chennai`,
          [`${category?.name} Hospitals in Hyderabad`]: `/hospitals/${category?.slug}/hyderabad`,
          [`${category?.name} Hospitals in Pune`]: `/hospitals/${category?.slug}/pune`,
          [`${category?.name} Hospitals in Ahmedabad`]: `/hospitals/${category?.slug}/ahmedabad`,
          [`${category?.name} Hospitals in Kolkata`]: `/hospitals/${category?.slug}/kolkata`,
          [`${category?.name} Hospitals in Noida`]: `/hospitals/${category?.slug}/noida`,
          [`${category?.name} Hospitals in Gurgaon`]: `/hospitals/${category?.slug}/gurgaon`,
        };

        await redisClient.set(
          `${REDIS_KEYS.BLOG_BY_SLUG}:${ASSISTED_KEYS.CITY_HOSPITAL_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );

        return result;
      }
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  // async serviceBasedLinks(category_ids: number[]) {
  //   try {
  //     const result: LooseObject = {
  //       label: "Other Searched Services",
  //       links: {},
  //     };
  //     const country: {
  //       name: string;
  //       slug: string;
  //     } = await this.countryRepo.getCountryById(COUNTRY_ID.INDIA);

  //     const serviceIds: number[] =
  //       await this.categoryRepo.getCategoryServiceIds(category_ids[0]);
  //     const services: {
  //       name: string;
  //       slug: string;
  //     }[] = await this.doctorRepo.getServicesBasedLinksOfCountry(
  //       COUNTRY_ID.INDIA,
  //       serviceIds
  //     );
  //     services.forEach((service) => {
  //       result.links[
  //         `${service?.name} in ${country?.name}`
  //       ] = `/${service.slug}/${country?.slug}`;
  //     });

  //     return result;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  // async specializationBasedLinks() {
  //   try {
  //     const result: LooseObject = {
  //       label: "Other Searched Doctor Specializations",
  //       links: {},
  //     };
  //     const country: {
  //       id: number;
  //       name: string;
  //       slug: string;
  //     } = await this.countryRepo.getCountryById(COUNTRY_ID.INDIA);

  //     const costPages: {
  //       meta_data: {
  //         category: {
  //           id: number;
  //         };
  //       };
  //     }[] = await this.costRepo.getCountryCategoryIds(country?.id);
  //     let categoryIds: number[] = [];
  //     for (const costPage of costPages) {
  //       if (costPage?.meta_data?.category?.id)
  //         categoryIds.push(costPage?.meta_data?.category?.id);
  //     }
  //     //remove duplicates from array of category ids
  //     categoryIds = [...new Set(categoryIds)];

  //     let specIds: number[] = [];
  //     for (let index = 0; index < categoryIds.length; index++) {
  //       const element = categoryIds[index];
  //       specIds.push(
  //         ...(await this.categoryRepo.getCategorySpecializationIds(element))
  //       );
  //     }
  //     // Remove duplicate specialization ids if present
  //     specIds = [...new Set(specIds)];
  //     const specializations: {
  //       name: string;
  //       slug: string;
  //     }[] =
  //       await this.facilityRepo.getSpecializationLinksByLocationByCountry(
  //         country?.id,
  //         specIds
  //       );

  //     specializations.forEach((specialization) => {
  //       result.links[
  //         `${specialization?.name}s in ${country?.name}`
  //       ] = `/${specialization.slug}/${country?.slug}`;
  //     });
  //     return result;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  // async getCategoryLinks(category_ids: number[]) {
  //   try {
  //     let result: LooseObject = {
  //       label: "Other Searched Category Hospitals",
  //       links: {},
  //     };
  //     const country: {
  //       id: number;
  //       name: string;
  //       slug: string;
  //     } = await this.countryRepo.getCountryById(COUNTRY_ID.INDIA);

  //     const costPages: {
  //       meta_data: {
  //         category: {
  //           id: number;
  //         };
  //       };
  //     }[] = await this.costRepo.getCountryCategoryIds(country?.id);
  //     let categoryIds: number[] = [];
  //     for (const costPage of costPages) {
  //       if (costPage?.meta_data?.category?.id)
  //         categoryIds.push(costPage?.meta_data?.category?.id);
  //     }

  //     //remove duplicates from array of category ids
  //     categoryIds = [...new Set(categoryIds)];
  //     if (categoryIds && categoryIds?.length > 0) {
  //       let categories = await this.categoryRepo.getCategoriesByCategoryIds(
  //         categoryIds
  //       );

  //       category_ids.forEach((obj) => {
  //         if (obj) {
  //           categories = categories.filter((item) => {
  //             return item.id !== obj;
  //           });
  //         }
  //       });

  //       categories = categories?.slice(0, 10);
  //       categories.forEach((category) => {
  //         result.links[
  //           `${category?.name} Hospitals in ${country?.name}`
  //         ] = `/hospitals/${category.slug}/${country?.slug}`;
  //       });
  //     }
  //     return result;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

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
          console.log({ faqsByTag });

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
            lead_template_id: number;
            lead_template_template_data: string;
          }[] = await this.leadRepo.getLeadTemplates(leadTemplateIdArray);
          result = leadTemplates?.map((leadTemplate) => {
            return {
              id: leadTemplate?.lead_template_id,
              template_data: leadTemplate?.lead_template_template_data,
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

  // async getRelatedDoctorListing(
  //   category_ids: number[],
  //   tags: { tag_id: number; tag: string; type: string; id: number }[]
  // ) {
  //   try {
  //     const cacheResults = await redisClient.get(
  //       `${REDIS_KEYS.RELATED_DOCTORS_LISTING}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`
  //     );
  //     if (cacheResults) {
  //       return JSON.parse(cacheResults);
  //     } else {
  //       const related_doctor_listing: {
  //         label: string;
  //         links: LooseObject;
  //       } = {
  //         label: "Related Doctors",
  //         links: {},
  //       };
  //       let service_ids: number[] = [];
  //       let doctors: any = [];
  //       for (let i = 0; i < category_ids.length; i++) {
  //         service_ids = [
  //           ...service_ids,
  //           ...(await this.categoryRepo.getCategoryServiceIds(category_ids[i])),
  //         ];
  //       }

  //       //Remove Duplicate service ids
  //       service_ids = [...new Set(service_ids)];
  //       let specialization_ids: number[] = [];
  //       for (let i = 0; i < category_ids.length; i++) {
  //         specialization_ids = [
  //           ...specialization_ids,
  //           ...(await this.categoryRepo.getCategorySpecializationIds(
  //             category_ids[i]
  //           )),
  //         ];
  //       }

  //       //Remove Duplicate specialization ids
  //       specialization_ids = [...new Set(specialization_ids)];

  //       if (service_ids.length > 0) {
  //         const serviceCountryPage = await getQueryManager()
  //           .createQueryBuilder(Service, "service")
  //           .select(["slug.slug AS slug", "service.name AS name"])
  //           .innerJoin(
  //             Slug,
  //             "slug",
  //             "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
  //           )
  //           .where(
  //             "service.id IN (:...service_ids) AND service.has_country_page = 1 AND service.status_id = 1",
  //             { service_ids }
  //           )
  //           .getRawMany();
  //         for (let service of serviceCountryPage) {
  //           related_doctor_listing.links[
  //             `${service.name} Doctors in India`
  //           ] = `/${service.slug}/india`;
  //         }
  //       }
  //       if (specialization_ids.length > 0) {
  //         const specializationCountryPage = await getQueryManager()
  //           .createQueryBuilder(Specialization, "specialization")
  //           .select(["slug.slug AS slug", "specialization.name AS name"])
  //           .innerJoin(
  //             Slug,
  //             "slug",
  //             "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
  //           )
  //           .where(
  //             "specialization.id IN (:...specialization_ids) AND specialization.has_country_page = 1 AND specialization.status_id = 1",
  //             {
  //               specialization_ids,
  //             }
  //           )
  //           .getRawMany();

  //         for (let specialization of specializationCountryPage) {
  //           related_doctor_listing.links[
  //             `${specialization.name} Doctors in India`
  //           ] = `/${specialization.slug}/india`;
  //         }
  //       }
  //       for (let i = 0; i < tags.length; i++) {
  //         if (tags[i].tag === "Turkey" && specialization_ids.length > 0) {
  //           const specializations = await getQueryManager()
  //             .createQueryBuilder(Slug, "slug")
  //             .select([
  //               "city.id AS id",
  //               "city.name AS name",
  //               "slug.slug AS city_slug",
  //               "specialization_slug.slug AS specialization_slug",
  //               "specialization.name AS specialization_name",
  //             ])
  //             .where(
  //               "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
  //             )
  //             .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
  //             .innerJoin(
  //               Slug,
  //               "specialization_slug",
  //               "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
  //               { specialization_ids }
  //             )
  //             .leftJoin(
  //               Specialization,
  //               "specialization",
  //               "specialization.id = specialization_slug.sluggable_id"
  //             )
  //             .leftJoin(State, "state", "state.country_id = 223")
  //             // .where("city.name=:name and city.id=:id", {
  //             //   name: tags[i].tag,
  //             //   id: tags[i].id,
  //             // })
  //             .where(
  //               "specialization.status_id = 1 AND specialization.has_city_page = 1"
  //             )
  //             .limit(4)
  //             .getRawMany();

  //           doctors = [...doctors, ...specializations];
  //         }
  //         if (tags[i].type === "City" && specialization_ids.length > 0) {
  //           const specializations = await getQueryManager()
  //             .createQueryBuilder(Slug, "slug")
  //             .select([
  //               "city.id AS id",
  //               "city.name AS name",
  //               "slug.slug AS city_slug",
  //               "specialization_slug.slug AS specialization_slug",
  //               "specialization.name AS specialization_name",
  //             ])
  //             .where(
  //               "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
  //             )
  //             .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
  //             .leftJoin(
  //               Slug,
  //               "specialization_slug",
  //               "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
  //               { specialization_ids }
  //             )
  //             .leftJoin(
  //               Specialization,
  //               "specialization",
  //               "specialization.id = specialization_slug.sluggable_id"
  //             )

  //             .where("city.name=:name and city.id=:id", {
  //               name: tags[i].tag,
  //               id: tags[i].id,
  //             })
  //             .andWhere(
  //               "specialization.status_id = 1 AND specialization.has_city_page = 1"
  //             )
  //             .limit(4)
  //             .getRawMany();

  //           doctors = [...doctors, ...specializations];
  //           if (doctors.length > 10) break;
  //         } else {
  //           if (
  //             tags[i].type === "Specialization" &&
  //             specialization_ids.length > 0
  //           ) {
  //             let specializations = await getQueryManager()
  //               .createQueryBuilder(Slug, "slug")
  //               .select([
  //                 "specialization_slug.slug AS specialization_slug",
  //                 "specialization.name AS specialization_name",
  //               ])

  //               .leftJoin(
  //                 Slug,
  //                 "specialization_slug",
  //                 "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
  //                 { specialization_ids }
  //               )
  //               .leftJoin(
  //                 Specialization,
  //                 "specialization",
  //                 "specialization.id = specialization_slug.sluggable_id"
  //               )

  //               .andWhere("specialization.status_id = 1")
  //               .limit(4)
  //               .getRawMany();

  //             doctors = [...doctors, ...specializations];
  //             if (doctors.length > 10) break;
  //           }
  //         }
  //       }
  //       doctors = [...new Set(doctors)];
  //       const doctorsLength = doctors.length > 10 ? 10 : doctors.length;

  //       for (let i = 0; i < doctorsLength; i++) {
  //         const doctor = doctors[i];
  //         if (doctor.city_slug && doctor.service_name) {
  //           related_doctor_listing.label = `${doctor.service_name} Doctors in ${doctor.name}`;
  //           related_doctor_listing.links[
  //             `${doctor?.service_name}`
  //           ] = `/${doctor.service_slug}/${doctor.city_slug}`;
  //         } else if (doctor.city_slug && doctor.specialization_slug) {
  //           related_doctor_listing.label = `${doctor.specialization_slug} Doctors in ${doctor.name}`;
  //           related_doctor_listing.links[
  //             `${doctor.specialization_name}`
  //           ] = `/${doctor.specialization_slug}/${doctor.name}`;
  //         } else {
  //           related_doctor_listing.links[
  //             `${
  //               doctor.service_name || doctor.specialization_name
  //             } Doctors in India`
  //           ] = `/${doctor.service_slug || doctor.specialization_slug}/india`;
  //         }
  //       }

  //       related_doctor_listing.links = Object.fromEntries(
  //         Object.entries(related_doctor_listing.links).slice(0, 6)
  //       );
  //       await redisClient.set(
  //         `${REDIS_KEYS.RELATED_DOCTORS_LISTING}:${ASSISTED_KEYS.CATEGORY_IDS}#${category_ids}`,
  //         JSON.stringify(related_doctor_listing),
  //         {
  //           EX: EXPIRY.FIVE_DAYS,
  //         }
  //       );
  //       return related_doctor_listing;
  //     }
  //   } catch (err: any) {
  //     throw err;
  //   }
  // }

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

            if (questions.length < 5 && blog?.tags.length > 0) {
              const TagIds: number[] = _.map(blog.tags, "id");
              const TaggedQuestions =
                await this.quesAnsRepo.getQuestionsByTagIds(TagIds, 5);
              questions.push(...TaggedQuestions);
            }

            relatedQuestions.questions = questions.map((question) => {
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
                            "display_picture"
                          ),
                          alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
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
            });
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

  async getRelatedCostPages(blog: {
    tag: { tag_id: number; tag: string; type: string; id: number }[];
    category_ids: number[];
  }) {
    try {
      let result: {
        label: string;
        links: { [key: string]: string };
      } = { label: "Related Treatment Cost", links: {} };

      if (blog.category_ids) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog?.category_ids}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.BLOG, this.getRelatedCostPages.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.BLOG, this.getRelatedCostPages.name);

          for (let tag of blog?.tag) {
            if (tag.tag === "Turkey" && blog?.category_ids.length > 0) {
              let related_cost_pages: {
                label: string;
                links: { [key: string]: string };
              } = {
                label: "Related Treatment Cost",
                links: {},
              };
              const service_ids: number[] = blog?.category_ids
                ? await this.categoryRepo.getCategoryServiceIds(
                    blog?.category_ids[0]
                  )
                : [];

              const costPages: {
                service_name: string;
                avg: number;
                page_url: string;
              }[] = await getQueryManager()
                .createQueryBuilder(Cost, "cost")
                .select(["cost_page_id", "avg", "page.url", "service.name"])
                .where("cost.costable_id IN (:...service_ids)", { service_ids })
                .andWhere("costable_type = 'Service'")
                .andWhere("location_type = 'Country' and location_id = 223")
                .innerJoin(Page, "page", "page.id = cost.cost_page_id")
                .innerJoin(Service, "service", "service.id = cost.costable_id")
                .limit(10)
                .getRawMany();

              if (costPages.length > 2) {
                for (let i = 0; i < costPages.length; i++) {
                  related_cost_pages.links[
                    `${costPages[i].service_name} - $${costPages[i].avg}`
                  ] = costPages[i].page_url;
                }
              }
              return related_cost_pages;
            }
          }

          if (blog?.category_ids.length > 0) {
            const relatedCostLinks: { [key: string]: string } = {};
            let service_ids: number[] = blog?.category_ids
              ? await this.categoryRepo.getCategoryServiceIds(
                  blog?.category_ids[0]
                )
              : [];

            const costPages: {
              service_name: string;
              avg: number;
              page_url: string;
            }[] = await getQueryManager()
              .createQueryBuilder(Cost, "cost")
              .select(["cost_page_id", "avg", "page.url", "service.name"])
              .where("cost.costable_id IN (:...service_ids)", { service_ids })
              .andWhere("costable_type = 'Service'")
              .andWhere("location_type = 'Country' and location_id = 101")
              .innerJoin(Page, "page", "page.id = cost.cost_page_id")
              .innerJoin(Service, "service", "service.id = cost.costable_id", {
                service_ids,
              })
              .limit(10)
              .getRawMany();

            if (costPages.length > 2) {
              for (let i = 0; i < costPages.length; i++) {
                relatedCostLinks[
                  `${costPages[i].service_name} - $${costPages[i].avg}`
                ] = costPages[i].page_url;
              }
            }
            result.links = relatedCostLinks;
          }

          await redisClient.set(
            `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.CATEGORY_IDS}#${blog?.category_ids}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FIVE_DAYS,
            }
          );

          return result;
        }
      }
    } catch (err: any) {
      throw err;
    }
  }

  // async getRelatedFacilityListing(
  //   categoryIds: number[],
  //   tags: { tag_id: number; tag: string; type: string; id: number }[],
  //   category: { name: string; slug: string; id: number }[]
  // ) {
  //   try {
  //     const relatedFacilityListing: {
  //       label: string;
  //       links: { [key: string]: string };
  //     } = {
  //       label: "Relevant Hospitals",
  //       links: {},
  //     };

  //     let facilities: {
  //       name: string;
  //       city_slug: string;
  //       category_slug: string;
  //       category_name: string;
  //     }[] = [];

  //     for (let i = 0; i < tags.length; i++) {
  //       if (tags[i].tag === "Turkey") {
  //         for (let i = 0; i < category.length; i++) {
  //           relatedFacilityListing.links[
  //             `${category[i].name} Hospitals in Turkey`
  //           ] = `/hospitals/${category[i].slug}/turkey`;
  //         }
  //         return relatedFacilityListing;
  //       }
  //       if (tags[i].type === "City") {
  //         facilities = await getQueryManager()
  //           .createQueryBuilder(City, "city")
  //           .select([
  //             "city.name AS name",
  //             "slug.slug AS city_slug",
  //             "category_slug.slug AS category_slug",
  //             "category.name AS category_name",
  //           ])
  //           .where("city.name=:name and city.id=:id", {
  //             name: tags[i].tag,
  //             id: tags[i].id,
  //           })
  //           .leftJoin("city.slug", "slug", "slug.sluggable_type = 'City'")
  //           .leftJoin(
  //             Slug,
  //             "category_slug",
  //             "category_slug.sluggable_id IN (:...categoryIds) and category_slug.sluggable_type = 'Category'",
  //             { categoryIds }
  //           )
  //           .leftJoin("category_slug.category", "category")
  //           .limit(8)
  //           .getRawMany();
  //       }
  //     }
  //     if (facilities.length > 2) {
  //       for (let i = 0; i < facilities.length; i++) {
  //         relatedFacilityListing.links[
  //           `${facilities[i].category_name} Hospitals in ${facilities[i].name}`
  //         ] = `/hospitals/${facilities[i].category_slug}/${facilities[i].city_slug}`;
  //       }
  //     } else {
  //       for (let i = 0; i < category.length; i++) {
  //         relatedFacilityListing.links[
  //           `${category[i].name} Hospitals in India`
  //         ] = `/hospitals/${category[i].slug}/india`;
  //       }
  //     }

  //     return relatedFacilityListing;
  //   } catch (err: any) {
  //     throw err;
  //   }
  // }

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

  // TODO (TO BE DELETED)
  // async getLeadFormSource(blog: { category_ids: number[]; title: string }) {
  //   try {

  //     if (blog?.category_ids.length > 0) {
  //       const lead_form_source: any = {
  //         source: blog?.title,
  //         service: null,
  //         specialization: {
  //           id: null,
  //           name: "",
  //         },
  //       };

  //       const specializations: number[] =
  //         await this.categoryRepo.getCategorySpecializationIds(
  //           blog?.category_ids[0]
  //         );

  //       if (specializations.length > 0) {
  //         lead_form_source.specialization.id = specializations[0];
  //         const spec_name = await getQueryManager()
  //           .createQueryBuilder(Specialization, "specialization")
  //           .select(["specialization.name AS name"])
  //           .where("specialization.id=:id", {
  //             id: specializations[0],
  //           })
  //           .getRawOne();

  //         lead_form_source.specialization.name = `${spec_name.name}`;
  //       }

  //       return lead_form_source;
  //     } else {
  //       return {
  //         source: blog?.title,
  //         service: null,
  //         specialization: null,
  //       };
  //     }
  //   } catch (err: any) {
  //     throw err;
  //   }
  // }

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
