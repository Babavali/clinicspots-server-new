import { forEach } from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Answer } from "../entity/answer.entity";
import { Blog } from "../entity/blog.entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import { City } from "../entity/city.entity";
import { Cost } from "../entity/cost.entity";
import { Doctor } from "../entity/doctor.entity";
import { DoctorEducation } from "../entity/doctorEducation.entity";
import { Employee } from "../entity/employee.entity";
import { Faq } from "../entity/faq.entity";
import { Media } from "../entity/media.entity";
import { Page } from "../entity/page.entity";
import { Question } from "../entity/question.entity";
import { QuestionCategory } from "../entity/questionCategory.entity";
import { Service } from "../entity/service.entity";
import { Slug } from "../entity/slug.entity";
import { Tag } from "../entity/tag.entity";
import { Taggable } from "../entity/taggable.entity";
import { View } from "../entity/view.entity";
import { container } from "../loaders/container";
import CategoryRepository from "./category.repository";

class BlogRepository {
  protected categoryRepo = container.cradle.categoryRepo;

  async getBlogBySlug(blogSlug: string) {
    const BLOG = await getQueryManager()
      .createQueryBuilder(Blog, "blog")
      .select([
        "blog.id as id",
        "blog.type as type",
        "blog.title as title",
        "slug.slug as slug",
        "blog.description as description",
        "blog.body as body",
        "blog.status_id as status_id",
        "blog.author_id as author_id",
        "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name,'bio',employee.bio,'title', employee.title,'website', employee.website) as author",
        "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name,'title',doctor.title_name,'url',doctor.website,'bio', doctor.bio,'gender',doctor.gender,'educations',COALESCE(JSON_ARRAYAGG(JSON_OBJECT('course',deducation.course,'college',deducation.college,'graduation_year',deducation.graduation_year))),'doctor_image',media.name) as doctor",
        "blog.created_at as created_at",
        "blog.updated_at as updated_at",
        "JSON_ARRAYAGG(category.id) as category_id",

        "JSON_ARRAYAGG(JSON_OBJECT('name',category.name,'slug',category_slug.slug)) as category_name",

        "JSON_ARRAYAGG(taggable.tag_id) as tag_id",
        "JSON_ARRAYAGG(JSON_OBJECT('tag',tag.tag,'type',tag.owner_type,'id',tag.owner_id)) as tag",
      ])
      .leftJoin(Slug, "slug", "slug.slug = :blogSlug", { blogSlug })
      .leftJoin(Employee, "employee", "employee.id=blog.author_id")
      .leftJoin(Doctor, "doctor", "doctor.id=blog.reviewed_by")
      .leftJoin(DoctorEducation, "deducation", "deducation.doctor_id=doctor.id")
      .leftJoin(
        Categorizable,
        "categorizable",
        "categorizable.categorizable_id = blog.id and categorizable.categorizable_type='Blog'"
      )
      .leftJoin(Category, "category", "category.id=categorizable.category_id")
      .leftJoin(
        Slug,
        "category_slug",
        "category_slug.sluggable_id = category.id and category_slug.sluggable_type = 'Category'"
      )
      .leftJoin(
        Taggable,
        "taggable",
        "taggable.taggable_id = blog.id and taggable.taggable_type='Blog'"
      )
      .leftJoin(Tag, "tag", "tag.id=taggable.tag_id")

      .addSelect(
        "(select Count((view.id)) from views view where view.viewable_id=blog.id and viewable_type='Blog')",
        "view_count"
      )
      .leftJoin(
        Media,
        "media",
        "media.entity_id = doctor.id AND media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
      )
      .where("blog.status_id = 1")
      .andWhere("slug.sluggable_id = blog.id and slug.sluggable_type = 'Blog'")
      .getRawOne();

    return BLOG;
  }

  async getRelatedDoctorListing(category_id, tag) {
    let service_id: any;
    if (category_id)
      service_id = await this.categoryRepo.getCategoryServiceIds(
        category_id[0]
      );

    // const doctors = await getQueryManager()
    //   .createQueryBuilder(Doctor, "doctor")
    //   .select([])
    // .leftJoin()
    return 1;
  }

  //TODO(not getting right questions logic wrong)
  async getRelatedQuestions(category_ids, tag) {
    let tag_id: any = [];
    for (let i = 0; i < tag.length; i++) {
      tag_id.push(tag[i].id);
    }
    const questions = await getQueryManager()
      .createQueryBuilder(Question, "question")
      .select([
        "question.id",
        "question.title",
        "question.body",
        "question.anonymity",
        "question.patient_age",
        "question.patient_gender",
        "question.author_id",
        "question.author_type",
        "question.status_id",
        "question.created_at",
        // "answer.body",
        "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body))as answer",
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
      .limit(5)
      .innerJoin(
        QuestionCategory,
        "qcategory",
        "qcategory.question_id = question.id and qcategory.category_id IN (:...category_ids)",
        { category_ids }
      )
      .innerJoin(Category, "category", "category.id = qcategory.category_id")
      .leftJoin(Tag, "tag", "tag.owner_type = 'City' and tag.id in (:...tag)", {
        tag: tag_id,
      })
      .orderBy("question.created_at", "DESC")
      .where("question.status_id = 1 and answer.status_id = 1")
      // .limit(5)
      .execute();

    console.log(questions);
    return questions;
  }

  async getRelatedCostPages(category_id) {
    let service_id: any;
    if (category_id)
      service_id = await this.categoryRepo.getCategoryServiceIds(
        category_id[0]
      );

    const CostPages = await getQueryManager()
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
    return CostPages;
  }

  async getRelatedFacilityListing(category_ids, tag) {
    for (let i in tag) {
      if (tag[i].type === "City") {
        let b = await getQueryManager()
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
            "category_slug.sluggable_id IN (:...category_ids) and category_slug.sluggable_type = 'Category'",
            { category_ids }
          )
          .leftJoin(
            Category,
            "category",
            "category.id = category_slug.sluggable_id"
          )
          .limit(8)
          .getRawMany();

        return b;
      }
    }
  }

  async getFaq(tag_id: any) {
    const FAQ = await getQueryManager()
      .createQueryBuilder(Taggable, "taggable")
      .select(["faq.question as question", "faq.answer as answer"])
      .where(
        "taggable.tag_id IN (:...tag_id) and taggable.taggable_type = 'Faq'",
        { tag_id }
      )
      .leftJoin(Faq, "faq", "faq.id = taggable.taggable_id")
      .limit(8)
      .getRawMany();
    return FAQ;
  }

  async getParentChildBlogs(category_ids, id) {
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
          { id: category_ids }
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
    return blogs.slice(0, limit);
  }
}

export default BlogRepository;
