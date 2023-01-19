import _, { lowerCase } from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import config from "../config";
import cls from "../plugins/cls";
import { getQueryManager } from "../core/dataLayes/manager";
import { Slug } from "../entity/slug.entity";
import { City } from "../entity/city.entity";
import { Specialization } from "../entity/specialization.entity";
import { Question } from "../entity/question.entity";
import { Answer } from "../entity/answer.entity";
import { Doctor } from "../entity/doctor.entity";
import { QuestionCategory } from "../entity/questionCategory.entity";
import { Category } from "../entity/category.entity";
import { Tag } from "../entity/tag.entity";
import { Cost } from "../entity/cost.entity";
import { Page } from "../entity/page.entity";
import { Service } from "../entity/service.entity";
import { Faq } from "../entity/faq.entity";
import { Taggable } from "../entity/taggable.entity";
import { Media } from "../entity/media.entity";
import { Blog } from "../entity/blog.entity";
import { Categorizable } from "../entity/categorizable.entity";

class BlogService {
  protected page: any;
  protected blog: any;
  protected title: string;
  protected description: string;
  protected body: string;

  protected blogRepo = container.cradle.blogRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected categoryRepo = container.cradle.categoryRepo;

  async blogPage(blogSlug: string) {
    this.page = await cls.get("page");

    const blog = await this.blogRepo.getBlogBySlug(blogSlug);
    this.blog = blog;
    this.title = blog?.title;
    this.description = blog?.description;
    this.body = blog?.body;

    blog.category_name = _.uniqBy(
      blog?.category_name,
      function (obj: { name: string; slug: string }) {
        return obj.name;
      }
    ).map((category) => {
      return {
        name: category.name,
        slug: category.slug,
      };
    });

    // blog.service_id = _.compact(
    //   _.uniq(
    //     blog.service_id.map((obj: { id: number }) => {
    //       return obj.id;
    //     })
    //   )
    // );

    //Remove Duplicates new method
    blog.category_id = [...new Set(blog.category_id)];

    blog.tag = _.uniqBy(
      blog?.tag,
      function (obj: { tag: string; type: string; id: number }) {
        return obj.tag;
      }
    ).map((tags) => {
      return {
        tag: tags.tag,
        type: tags.type,
        id: tags.id,
      };
    });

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
        bio: blog?.author.bio,
        type: "Employee",
        full_name: `${blog?.author.first_name} ${blog?.author.last_name}`,
        title: blog?.author.title,
        website: blog?.author.website,
      },
      medical_reviewer: {
        full_name: blog?.doctor?.first_name
          ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
          : null,
        url: blog?.doctor?.website,
        bio: blog?.doctor?.bio,
        gender: blog?.doctor?.gender,
        educations: blog?.doctor?.education ? [blog?.doctor?.education] : [],
        display_picture: blog?.doctor?.doctor_image?.name
          ? {
              url: getImageUrl(
                blog.doctor.doctor_image.name,
                "display_picture"
              ),
              alt_text: `${blog?.doctor?.first_name}'s image`,
            }
          : null,
      },
      last_edit: this.getLastEditAttribute(blog?.updated_at, blog?.created_at),
      category: this.getCategory(blog?.category_name),
      body: blog?.body,
      views_count: blog?.view_count,
    };

    return {
      blog: result,
      title: this.title,
      description: this.description,
      breadcrumbs: {
        Home: "/",
        Blogs: "/blogs",
        [this.blog.title]: this.page.url,
      },
      canonical_url: await this.getCanonicalUrl(),
      keywords: !this?.page?.meta_data["keywords"]
        ? ""
        : this?.page?.meta_data["keywords"].join(),
      leadTemplates: this.body.match("/%##LEAD_FORM=([1-9][0-9]*)##%/") || [],
      lead_form_source: await this.getLeadFormSource(
        blog?.category_id,
        blog?.slug
      ),
      parent_child_blogs: await this.getParentChildBlogs(
        blog?.category_id,
        blog?.id
      ),
      faq: await this.getFaq(blog?.tag_id),
      related_facility_listing: await this.getRelatedFacilityListing(
        blog?.category_id,
        blog?.tag,
        blog?.category_name
      ),
      related_questions: await this.getRelatedQuestions(
        blog?.category_id,
        blog?.tag,
        blog?.category_name
      ),
      related_cost_pages: await this.getRelatedCostPages(blog?.category_id),
      related_doctor_listing: await this.getRelatedDoctorListing(
        blog?.category_id,
        blog?.tag
      ),
    };
  }

  getCategory(category: [{ name: string; slug: string }]) {
    let category_name: any = [];
    for (let i = 0; i < category.length; i++) {
      category_name.push(category[i].name);
    }
    return category_name;
  }

  async getRelatedDoctorListing(category_id, tag) {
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
          .leftJoin(
            City,
            "city",
            "slug.sluggable_id = city.id and slug.sluggable_type = 'City'"
          )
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

        // let ser = await getQueryManager()
        //   .createQueryBuilder(Slug, "slug")
        //   .select([
        //     "city.id as id",
        //     "city.name as name",
        //     "slug.slug as city_slug",
        //     "service_slug.slug as service_slug",
        //     "service.name as service_name",
        //   ])
        //   .where(
        //     "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
        //   )
        //   // .having(
        //   //   "Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id",
        //   //   4
        //   // )
        //   .leftJoin(
        //     City,
        //     "city",
        //     "slug.sluggable_id = city.id and slug.sluggable_type = 'City'"
        //   )
        //   .leftJoin(
        //     Slug,
        //     "service_slug",
        //     "service_slug.sluggable_id IN (:...service_id) and service_slug.sluggable_type = 'Service'",
        //     { service_id }
        //   )
        //   .leftJoin(
        //     Service,
        //     "service",
        //     "service.id = service_slug.sluggable_id"
        //   )

        //   .where("city.name=:name and city.id=:id", {
        //     name: tag[i].tag,
        //     id: tag[i].id,
        //   })
        //   .andWhere("service.status_id = 1 AND service.has_city_page = 1")
        //   .limit(4)
        //   .getRawMany();

        // result = [...result, ...ser, ...spec];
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

            // .having(
            //   "Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id",
            //   4
            // )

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
        // if (tag[i].type === "Service") {
        //   let ser = await getQueryManager()
        //     .createQueryBuilder(Slug, "slug")
        //     .select([
        //       "service_slug.slug as service_slug",
        //       "service.name as service_name",
        //     ])

        //     // .having(
        //     //   "Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id",
        //     //
        //     // )
        //     .leftJoin(
        //       Slug,
        //       "service_slug",
        //       "service_slug.sluggable_id IN (:...service_id) and service_slug.sluggable_type = 'Service'",
        //       { service_id }
        //     )
        //     .leftJoin(
        //       Service,
        //       "service",
        //       "service.id = service_slug.sluggable_id"
        //     )
        //     .andWhere("service.status_id = 1")
        //     // .groupBy("service.name")
        //     .limit(4)
        //     .getRawMany();
        //   result = [...result, ...ser];
        //   if (result.length > 10) break;
        // }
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
  }

  async getRelatedQuestions(category_id, tag, category) {
    let related_questions: any = {
      label: "",
      questions_count: "",
      hub_page_links: {},
      hub_page_link: "",
      questions: [],
    };
    let length = category.length > 4 ? 4 : category.length;

    for (let i = 0; i < length; i++) {
      let category_name = category[i].name;
      related_questions.hub_page_links[
        `${category_name}`
      ] = `/questions/${category[i].slug}`;
    }
    related_questions.hub_page_link = `/questions/${category[length - 1].slug}`;

    let tag_id: any = [];
    for (let i = 0; i < tag.length; i++) {
      tag_id.push(tag[i].id);
    }
    const questions = await getQueryManager()
      .createQueryBuilder(Question, "question")
      .select([
        "question.id as id",
        "question.title as title",
        "question.body as question_body",
        "question_slug.slug as question_slug",
        "question.patient_age as patient_age",
        "question.patient_gender as patient_gender",
        "question.author_id",
        "question.author_type",
        "question.created_at",
        "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body,'author_type',answer.author_type,'first_name',doctor.first_name,'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name))as top_answer",
        "qcategory.category_id",
      ])
      .innerJoin(
        Answer,
        "answer",
        "answer.question_id = question.id and answer.author_type = 'Doctor'"
      )
      .orderBy("answer.created_at", "DESC")
      .groupBy("answer.id")
      .groupBy("question.id")
      .innerJoin(Doctor, "doctor", "answer.author_id = doctor.id ")
      .leftJoin(
        Slug,
        "slug",
        "slug.sluggable_id = doctor.id and slug.sluggable_type = 'Doctor'"
      )
      .leftJoin(
        Slug,
        "question_slug",
        "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
      )
      .innerJoin(
        QuestionCategory,
        "qcategory",
        "qcategory.question_id = question.id and qcategory.category_id IN (:...category_id)",
        { category_id }
      )
      .innerJoin(Category, "category", "category.id = qcategory.category_id")
      .leftJoin(Tag, "tag", "tag.owner_type = 'City' and tag.id in (:...tag)", {
        tag: tag_id,
      })
      .orderBy("question.created_at", "DESC")
      .where("question.status_id = 1 and answer.status_id = 1")
      .execute();
    related_questions.questions_count = questions.length;
    related_questions.label = `Question and Answers (${questions.length})`;

    for (let i = 0; i < 5; i++) {
      related_questions.questions.push({
        body: questions[i].question_body,
        slug: questions[i].question_slug,
        meta_text: `${questions[i].patient_gender} | ${questions[i].patient_age}`,
        top_answer: {
          body: questions[i].top_answer[0].body,
          author: {
            author_type: questions[i].top_answer[0].author_type,
            full_name: `${questions[i].top_answer[0].title_name} ${questions[i].top_answer[0].first_name} ${questions[i].top_answer[0].last_name}`,
            display_picture: "",
          },
          url: `/doctor/${questions[i].top_answer[0].slug}`,
          slug: questions[i].top_answer[0].slug,
        },
      });
    }

    return related_questions;
  }

  async getRelatedCostPages(category_id) {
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
  }

  async getRelatedFacilityListing(category_id, tag, category_name) {
    let related_facility_listing: any = {
      label: "Related Facility Listing",
      links: {},
    };
    let facilities: any;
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
          .leftJoin(
            Slug,
            "slug",
            "slug.sluggable_id = city.id and slug.sluggable_type = 'City'"
          )
          .leftJoin(
            Slug,
            "category_slug",
            "category_slug.sluggable_id IN (:...category_id) and category_slug.sluggable_type = 'Category'",
            { category_id }
          )
          .leftJoin(
            Category,
            "category",
            "category.id = category_slug.sluggable_id"
          )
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
      for (let i = 0; i < category_name.length; i++) {
        related_facility_listing.links[
          `${category_name[i].name} Hospitals in India`
        ] = `/hospitals/${category_name[i].slug}/india`;
      }
    }

    return related_facility_listing;
  }

  async getFaq(tag_id) {
    const faqs = await getQueryManager()
      .createQueryBuilder(Taggable, "taggable")
      .select(["faq.question as question", "faq.answer as answer"])
      .where(
        "taggable.tag_id IN (:...tag_id) and taggable.taggable_type = 'Faq'",
        { tag_id }
      )
      .leftJoin(Faq, "faq", "faq.id = taggable.taggable_id")
      .limit(8)
      .getRawMany();
    let result: any = {
      label: "Frequently Asked Questions",
      data: [],
    };
    for (let i = 0; i < faqs.length; i++) {
      result.data[i] = {
        question: faqs[i].question,
        answer: faqs[i].answer,
      };
    }
    return result;
  }

  async getParentChildBlogs(category_id, id) {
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
    let a = await getQueryManager()
      .createQueryBuilder(Blog, "blog")
      .select([
        "blog.id as id",
        "blog.title as title",
        "blog.description as description",
        "slug.slug as slug",
        "media.name as banner",
      ])
      .leftJoin(
        Slug,
        "slug",
        "slug.sluggable_id = blog.id and slug.sluggable_type = 'Blog'"
      )
      .leftJoin(
        Media,
        "media",
        "media.entity_id = blog.id and media.entity_type = 'Blog' and media.purpose = 'banner'"
      )
      .where("blog.parent_id=:id", { id })
      .limit(limit)
      .getRawMany();

    if (a.length < limit) {
      let b = await getQueryManager()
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
        .where(
          "categorizable.category_id IN (:...id) and categorizable.categorizable_type='Blog'",
          { id: category_id }
        )
        .innerJoin(Blog, "blog", "blog.id=categorizable.categorizable_id")
        .leftJoin(
          Slug,
          "slug",
          "slug.sluggable_id = blog.id and slug.sluggable_type = 'Blog'"
        )
        .leftJoin(
          Media,
          "media",
          "media.entity_id = blog.id and media.entity_type = 'Blog' and media.purpose = 'banner'"
        )

        .andWhere("blog.parent_id is null and blog.status_id=1")
        .limit(limit)
        .getRawMany();
      blogs = [...blogs, ...b];
    }

    if (a.length > 0) blogs = [...blogs, ...a];
    blogs = blogs.slice(0, limit);
    for (let i = 0; i < blogs.length; i++) {
      ids[i] = {
        label: blogs[i].title,
        description: blogs[i].description,
        url: `/blog/${blogs[i].slug}`,
        banner: {
          url: getImageUrl(blogs[i].banner),
          alt_text: "Blog Banner Image",
        },
        slug: blogs[i].slug,
      };
    }

    return ids;
  }

  async getLeadFormSource(category_id, title) {
    let lead_form_source = {
      source: "",
      service: null,
      specialization: {
        id: null,
        name: "",
      },
    };

    //todo this is left(convert title to slug)

    // $lead_form_source['source'] = Str::slug($this->blog->title);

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

    // lead_form_source.source = `${facilityCity}-${facilitySlug}`;

    return lead_form_source;
  }

  async getCanonicalUrl() {
    const frontendHost = config.app.frontend_host;
    const frontendPath = await cls.get("X-PUBLIC-URL");

    return this?.page?.canonical_url || `${frontendHost}${frontendPath || ""}`;
  }

  getLastEditAttribute(updated_at: any, created_at: any) {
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

    if (updated_at.valueOf() > created_at.valueOf())
      return `Updated on ${updated_at.getDate()}th, ${
        monthNames[updated_at.getMonth()]
      }'${updated_at.getFullYear() % 100}`;
    else
      return `Created on ${created_at.getDate()}th, ${
        monthNames[created_at.getMonth()]
      }'${created_at.getFullYear() % 100}`;
  }
}

export default BlogService;
