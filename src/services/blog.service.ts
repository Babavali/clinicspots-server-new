import _ from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import config from "../config";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Slug,
  City,
  Specialization,
  Question,
  Categorizable,
  Tag,
  Cost,
  Page,
  Service,
  Faq,
  Taggable,
  Blog,
} from "../entity";
import { PageOptionsDto } from "../dtos";
import { NotFound } from "../exceptions";
class BlogService {
  protected blogs: any;
  protected blogRepo = container.cradle.blogRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected docService = container.cradle.doctorService;

  async blogListing(
    customPage: Page,
    x_public_url: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      this.blogs = await this.blogRepo.getBlogListing(pageOptionsDto);

      const result = await Promise.all(
        this.blogs.data.map(async (blog) => {
          blog.category_obj = _.uniqBy(
            blog.category_obj,
            function (obj: { name: string; slug: string; id: number }) {
              return obj.name;
            }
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
              url: blog?.doctor?.url,
              gender: blog?.doctor?.gender,
              experiences: null,

              display_picture: blog?.doctor?.doctor_image
                ? {
                    url: getImageUrl(
                      blog.doctor.doctor_image,
                      "display_picture"
                    ),
                    alt_text: `${blog?.doctor?.first_name}'s image`,
                  }
                : null,
            },

            categories: _.map(blog?.category_obj, "name"),
            created_at: (blog?.created_at).toDateString(),
          };
        })
      );
      return {
        blogs: result,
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
        canonical_url: await this.getCanonicalUrl(customPage, x_public_url),
        lead_form_source: {
          source: "blogs",
          service: null,
          specialization: null,
        },
        meta_data: this.blogs.meta,
      };
    } catch (error) {
      throw error;
    }
  }

  async blogPage(customPage: Page, x_public_url: string, blogSlug: string) {
    try {
      const blog = await this.blogRepo.getBlogBySlug(blogSlug);
      if (!blog) {
        throw new NotFound({ message: "Page not found" });
      }
      blog.category_obj = _.uniqBy(
        blog?.category_obj,
        function (obj: { name: string; slug: string; id: number }) {
          return obj.name;
        }
      ).map((category) => {
        return {
          name: category.name,
          slug: category.slug,
          id: category.id,
        };
      });

      //Remove Duplicates set method
      // service_id = [...new Set(service_id)];

      blog.category_id = _.map(blog?.category_obj, "id");

      blog.tag = _.uniqBy(
        blog?.tag,
        function (obj: {
          tag_id: number;
          tag: string;
          type: string;
          id: number;
        }) {
          return obj.tag;
        }
      ).map((tags) => {
        return {
          tag_id: tags.tag_id,
          tag: tags.tag,
          type: tags.type,
          id: tags.id,
        };
      });
      if (blog?.doctor) {
        blog.doctor.educations = _.uniqBy(
          blog?.doctor?.educations,
          function (obj: {
            field_of_study: string;
            course: string;
            college: string;
            graduation_year: string;
          }) {
            return obj.course;
          }
        );
        for (const education of blog?.doctor?.educations) {
          education.graduation_year = education?.graduation_year
            ? await this.convertYearToNumber(education?.graduation_year)
            : null;
        }
      }

      let result = {
        id: blog?.id,
        name: blog?.name,
        type: blog?.type,
        slug: blog?.slug || null,
        url: `/blog/${blog?.slug}`,
        title: blog?.title,
        description: blog?.description,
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
          full_name: `${blog?.author.first_name} ${blog?.author.last_name}`,
          title: blog?.author.title,
        },
        medical_reviewer: {
          full_name: blog?.doctor?.first_name
            ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
            : null,
          url: blog?.doctor?.website,
          educations:
            blog?.doctor?.educations[0]?.course ||
            blog?.doctor?.educations[0]?.college ||
            blog?.doctor?.educations[0]?.year
              ? blog?.doctor?.educations
              : [],
          display_picture: blog?.doctor?.doctor_image
            ? {
                url: getImageUrl(blog.doctor.doctor_image, "display_picture"),
                alt_text: `${blog?.doctor?.first_name}'s image`,
              }
            : null,
          bio: await this.docService.getDoctorBio(blog?.doctor_id),
        },
        last_edit: this.getLastEditAttribute(
          blog?.updated_at,
          blog?.created_at
        ),
        category: _.map(blog?.category_obj, "name"),
        body: blog?.body,
        views_count: blog?.view_count,
      };

      return {
        blog: result,
        title: blog?.title,
        description: blog?.description,
        breadcrumbs: {
          Home: "/",
          Blogs: "/blogs",
          [blog?.title]: customPage?.url,
        },
        canonical_url: await this.getCanonicalUrl(customPage, x_public_url),
        keywords: !customPage?.meta_data["keywords"]
          ? ""
          : customPage?.meta_data["keywords"].join(),
        leadTemplates:
          blog?.body?.match("/%##LEAD_FORM=([1-9][0-9]*)##%/") || [], //TODO: work on the regex
        lead_form_source: await this.getLeadFormSource(
          blog?.category_id,
          blog?.slug
        ),
        parent_child_blogs: await this.getParentChildBlogs(
          blog?.category_id,
          blog?.id
        ),
        faqs: await this.getFaq(_.map(blog?.tag, "id")),
        related_facility_listing: await this.getRelatedFacilityListing(
          blog?.category_id,
          blog?.tag,
          blog?.category_obj
        ),
        related_questions: await this.getRelatedQuestions(
          blog?.category_id,
          blog?.tag,
          blog?.category_obj
        ),
        related_cost_pages: await this.getRelatedCostPages(blog?.category_id),
        related_doctor_listing: await this.getRelatedDoctorListing(
          blog?.category_id,
          blog?.tag
        ),
      };
    } catch (err) {
      throw err;
    }
  }

  async convertYearToNumber(year: string) {
    if (year) {
      const base64Year = year.substring(14);
      const numberYear = Buffer.from(base64Year, "base64").toString("ascii");
      return numberYear;
    } else {
      return "";
    }
  }

  //TODO(work on the logic of relations in getRelatedDoctorListing function)
  async getRelatedDoctorListing(
    category_id: number[],
    tag: [{ tag_id: number; tag: string; type: string; id: number }]
  ) {
    try {
      let related_doctor_listing: any = {
        label: "Related Doctors",
        links: {},
      };
      let service_id: any = [];
      let result: any = [];
      for (let i = 0; i < category_id.length; i++) {
        service_id = [
          ...service_id,
          ...(await this.categoryRepo.getCategoryServiceIds(category_id[i])),
        ];
      }
      //Remove Duplicate service ids
      service_id = [...new Set(service_id)];
      let specialization_id: any = [];
      for (let i = 0; i < category_id.length; i++) {
        specialization_id = [
          ...specialization_id,
          ...(await this.categoryRepo.getCategorySpecializationIds(
            category_id[i]
          )),
        ];
      }
      //Remove Duplicate specialization ids
      specialization_id = [...new Set(specialization_id)];
      let service_length = service_id.length > 5 ? 5 : service_id.length;
      service_id = service_id.slice(0, service_length);

      let specialization_length =
        specialization_id.length > 5
          ? specialization_id.length
          : specialization_id.length;
      specialization_id = specialization_id.slice(0, specialization_length);

      for (let i in tag) {
        if (tag[i].type === "City") {
          let spec = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "city.id as id",
              "city.name as name",
              "slug.slug as city_slug",
              "specialization_slug.slug as specialization_slug",
              "specialization.name as specialization_name",
            ])
            .where(
              "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
            )
            // .having(
            //   "Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id",
            //   4
            // )
            .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "specialization_slug",
              "specialization_slug.sluggable_id IN (:...specialization_id) and specialization_slug.sluggable_type = 'Specialization'",
              { specialization_id }
            )
            .leftJoin(
              Specialization,
              "specialization",
              "specialization.id = specialization_slug.sluggable_id"
            )

            .where("city.name=:name and city.id=:id", {
              name: tag[i].tag,
              id: tag[i].id,
            })
            .andWhere(
              "specialization.status_id = 1 AND specialization.has_city_page = 1"
            )
            .limit(4)
            .getRawMany();

          result = [...result, ...spec];
          if (result.length > 10) break;
          // }
        } else {
          if (tag[i].type === "Specialization") {
            let spec = await getQueryManager()
              .createQueryBuilder(Slug, "slug")
              .select([
                "specialization_slug.slug as specialization_slug",
                "specialization.name as specialization_name",
              ])

              .leftJoin(
                Slug,
                "specialization_slug",
                "specialization_slug.sluggable_id IN (:...specialization_id) and specialization_slug.sluggable_type = 'Specialization'",
                { specialization_id }
              )
              .leftJoin(
                Specialization,
                "specialization",
                "specialization.id = specialization_slug.sluggable_id"
              )

              .andWhere("specialization.status_id = 1")
              // .groupBy("specialization.name")
              .limit(4)
              .getRawMany();
            result = [...result, ...spec];
            if (result.length > 10) break;
          }
        }
      }
      result = [...new Set(result)];
      let l = result.length > 10 ? 10 : result.length;

      for (let i = 0; i < l; i++) {
        let doctor = result[i];
        let service_name = doctor.service_name;
        if (doctor.city_slug && doctor.service_name) {
          related_doctor_listing.label = `${doctor.service_name} Doctors in ${doctor.name}`;
          related_doctor_listing.links[
            `${service_name}`
          ] = `/${doctor.service_slug}/${doctor.city_slug}`;
        } else if (doctor.city_slug && doctor.specialization_slug) {
          related_doctor_listing.label = `${doctor.specialization_slug} Doctors in ${doctor.name}`;
          related_doctor_listing.links[
            `${doctor.specialization_name}`
          ] = `/${doctor.specialization_slug}/${doctor.name}`;
        } else {
          related_doctor_listing.links[
            `${
              doctor.service_name || doctor.specialization_name
            } Doctors in India`
          ] = `/${doctor.service_slug || doctor.specialization_slug}/india`;
        }
      }
      return related_doctor_listing;
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedQuestions(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    category: { name: string; slug: string; id: number }[]
  ) {
    try {
      let related_questions: any = {
        label: "Question and Answers",
        hub_page_links: {},
        hub_page_link: "/questions/",
        questions: [],
      };

      let length = category.length > 4 ? 4 : category.length;
      if (category.length > 0) {
        for (let i = 0; i < length; i++) {
          let category_name = category[i].name;
          related_questions.hub_page_links[
            `${category_name}`
          ] = `/questions/${category[i].slug}`;
        }
        related_questions.hub_page_link = `/questions/${
          category[length - 1]?.slug
        }`;

        let tag_ids: number[] = _.map(tags, "id");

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
            "JSON_ARRAYAGG(JSON_OBJECT('body', answer.body, 'author_type', answer.author_type, 'first_name', doctor.first_name, 'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name))as top_answer",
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
            "tag.owner_type = 'City' and tag.id in (:...tag)",
            {
              tag: tag_ids,
            }
          )
          .orderBy("question.created_at", "DESC")
          .where("question.status_id = 1 and answer.status_id = 1")
          .limit(5)
          .execute();

        related_questions.questions = Questions.map((question) => {
          return {
            body: question?.question_body,
            slug: question?.question_slug,
            meta_text:
              question?.patient_age && question.patient_gender
                ? `${question?.patient_gender} | ${question?.patient_age}`
                : null,
            top_answer: {
              body: question?.top_answer[0]?.body,
              author: {
                author_type: question?.top_answer[0]?.author_type,
                full_name: `${question?.top_answer[0]?.title_name} ${question?.top_answer[0]?.first_name} ${question?.top_answer[0]?.last_name}`,
                display_picture: "",
              },
              url: `/doctor/${question?.top_answer[0]?.slug}`,
              slug: question?.top_answer[0]?.slug,
            },
          };
        });

        return related_questions;
      } else {
        return related_questions;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedCostPages(category_id: number[]) {
    try {
      if (category_id.length > 0) {
        let related_cost_pages: any = {
          label: "Cost of Heart Treatment in India",
          links: {},
        };
        let service_id: any;
        if (category_id)
          service_id = await this.categoryRepo.getCategoryServiceIds(
            category_id[0]
          );

        const costPages = await getQueryManager()
          .createQueryBuilder(Cost, "cost")
          .select(["cost_page_id", "avg", "page.url", "service.name"])
          .where("cost.costable_id IN (:...service_id)", { service_id })
          .andWhere("costable_type = 'Service'")
          .andWhere("location_type = 'Country' and location_id = 101")
          .innerJoin(Page, "page", "page.id = cost.cost_page_id")
          .innerJoin(Service, "service", "service.id = cost.costable_id", {
            service_id,
          })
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
      } else {
        return null;
      }
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedFacilityListing(
    category_id: number[],
    tag: [{ tag_id: number; tag: string; type: string; id: number }],
    category_obj: [{ name: string; slug: string; id: number }]
  ) {
    try {
      let related_facility_listing: any = {
        label: "Related Facility Listing",
        links: {},
      };
      let facilities: any = [];
      // if (tag) {
      for (let i in tag) {
        if (tag[i].type === "City") {
          facilities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "city.name as name",
              "slug.slug as city_slug",
              "category_slug.slug as category_slug",
              "category.name as category_name",
            ])
            .where("city.name=:name and city.id=:id", {
              name: tag[i].tag,
              id: tag[i].id,
            })
            .leftJoin("city.slug", "slug", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "category_slug",
              "category_slug.sluggable_id IN (:...category_id) and category_slug.sluggable_type = 'Category'",
              { category_id }
            )
            .leftJoin("slug.category", "category")
            .limit(8)
            .getRawMany();
        }
      }
      //TODO(work on categoryCityFacilityCount)
      if (facilities.length > 2) {
        for (let i = 0; i < facilities.length; i++) {
          related_facility_listing.links[
            `${facilities[i].category_name} Hospitals in ${facilities[i].name}`
          ] = `/hospitals/${facilities[i].category_slug}/${facilities[i].city_slug}`;
        }
      } else {
        for (let i = 0; i < category_obj.length; i++) {
          related_facility_listing.links[
            `${category_obj[i].name} Hospitals in India`
          ] = `/hospitals/${category_obj[i].slug}/india`;
        }
      }

      return related_facility_listing;
    } catch (err: any) {
      throw err;
    }
  }

  async getFaq(tag_id: number[]) {
    try {
      const Label = "Frequently Asked Questions";

      let faqs: any = [];
      if (tag_id.length > 0) {
        faqs = await getQueryManager()
          .createQueryBuilder(Taggable, "taggable")
          .select(["faq.question as question", "faq.answer as answer"])
          .where(
            "taggable.tag_id IN (:...tag_id) and taggable.taggable_type = 'Faq'",
            { tag_id }
          )
          .innerJoin(Faq, "faq", "faq.id = taggable.taggable_id")
          .limit(8)
          .getRawMany();
      }

      let result: any = {
        data: [],
      };
      result.data = faqs.map((faq) => {
        return {
          question: faq.question,
          answer: faq.answer,
        };
      });
      return { label: Label, data: result.data };
    } catch (err: any) {
      throw err;
    }
  }

  async getParentChildBlogs(category_id: number[], id: number) {
    try {
      let ids: any = [
        {
          label: "",
          description: "",
          url: "",
          banner: "",
          slug: "",
        },
      ];

      let blogs: any = [];
      let limit = 8;
      let parentBlog = await getQueryManager()
        .createQueryBuilder(Blog, "blog")
        .select([
          "blog.id as id",
          "blog.title as title",
          "blog.description as description",
          "slug.slug as slug",
          "media.name as banner",
        ])
        .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
        .leftJoin(
          "blog.media",
          "media",
          "media.entity_type = 'Blog' and media.purpose = 'blog_banner'"
        )
        .where("blog.parent_id=:id", { id })
        .limit(limit)
        .getRawMany();

      if (parentBlog.length < limit && category_id.length > 0) {
        let childBlog = await getQueryManager()
          .createQueryBuilder(Categorizable, "categorizable")
          .select([
            "blog.id as id",
            "categorizable.category_id as category_id",
            "categorizable.id as cat_id",
            "blog.title as title",
            "blog.description as description",
            "slug.slug as slug",
            "media.name as banner",
          ])
          .innerJoin(Blog, "blog", "blog.id = categorizable.categorizable_id")
          .leftJoin("blog.slug", "slug", "slug.sluggable_type = 'Blog'")
          .leftJoin(
            "blog.media",
            "media",
            "media.entity_type = 'Blog' and media.purpose = 'blog_banner'"
          )
          .where(
            "categorizable.category_id IN (:...id) and categorizable.categorizable_type='Blog'",
            { id: category_id }
          )
          .andWhere("blog.parent_id IS null and blog.status_id = 1")
          .limit(limit)
          .getRawMany();
        blogs = [...blogs, ...childBlog];
      }

      if (parentBlog.length > 0) blogs = [...blogs, ...parentBlog];
      blogs = blogs.slice(0, limit);
      for (let i = 0; i < blogs.length; i++) {
        ids[i] = {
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

      return ids;
    } catch (err: any) {
      throw err;
    }
  }

  async getLeadFormSource(category_id: number[], title: string) {
    try {
      let lead_form_source = {
        source: "",
        service: null,
        specialization: {
          id: null,
          name: "",
        },
      };

      lead_form_source.source = title;
      const specializations =
        await this.categoryRepo.getCategorySpecializationIds(category_id[0]);
      if (specializations.length > 0) {
        lead_form_source.specialization.id = specializations[0];
        const spec_name = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select(["specialization.name as name"])
          .where("specialization.id=:id", {
            id: specializations[0],
          })
          .getRawOne();

        lead_form_source.specialization.name = `${spec_name.name}`;
      }

      return lead_form_source;
    } catch (err: any) {
      throw err;
    }
  }

  async getCanonicalUrl(customPage: Page, x_public_url: string) {
    try {
      const frontendHost = config.app.frontend_host;
      const frontendPath = x_public_url;

      return customPage?.canonical || `${frontendHost}${frontendPath || ""}`;
    } catch (error) {
      throw error;
    }
  }

  getLastEditAttribute(updated_at: Date, created_at: Date) {
    try {
      const monthNames = [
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

      if (updated_at?.valueOf() > created_at?.valueOf())
        return `Updated on ${updated_at.getDate()}th, ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else
        return `Created on ${created_at?.getDate()}th, ${
          monthNames[created_at?.getMonth()]
        }'${created_at?.getFullYear() % 100}`;
    } catch (error) {
      throw error;
    }
  }
}

export default BlogService;
