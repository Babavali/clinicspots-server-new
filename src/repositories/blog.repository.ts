import { getQueryManager } from "../core/dataLayes/manager";
import { Blog } from "../entity/blog.entity";
import { Categorizable } from "../entity/categorizable.entity";
import { Category } from "../entity/category.entity";
import { Doctor } from "../entity/doctor.entity";
import { DoctorEducation } from "../entity/doctorEducation.entity";
import { Employee } from "../entity/employee.entity";
import { Media } from "../entity/media.entity";
import { Slug } from "../entity/slug.entity";
import { Tag } from "../entity/tag.entity";
import { Taggable } from "../entity/taggable.entity";
import { container } from "../loaders/container";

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
        "banner.name as banner_name",
        "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name,'bio',employee.bio,'title', employee.title,'website', employee.website) as author",
        "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name,'title',doctor.title_name,'url',doctor.website,'bio', doctor.bio,'gender',doctor.gender,'educations',COALESCE(JSON_ARRAYAGG(JSON_OBJECT('course',deducation.course,'college',deducation.college,'graduation_year',deducation.graduation_year))),'doctor_image',media.name) as doctor",
        "blog.created_at as created_at",
        "blog.updated_at as updated_at",
        "JSON_ARRAYAGG(category.id) as category_id",
        "JSON_ARRAYAGG(category.name) as category_n",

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
      .leftJoin(
        Media,
        "banner",
        "banner.entity_id = blog.id AND banner.entity_type = 'Blog' AND banner.purpose = 'blog_banner'"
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
}

export default BlogRepository;
