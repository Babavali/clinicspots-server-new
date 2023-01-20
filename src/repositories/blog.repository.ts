import { getQueryManager } from "../core/dataLayes/manager";
import { container } from "../loaders/container";
import {
  Slug,
  Doctor,
  Categorizable,
  Category,
  Tag,
  Taggable,
  Media,
  Blog,
  DoctorEducation,
  Employee,
} from "../entity";
import DbException from "../exceptions/Db.exception";

class BlogRepository {
  protected categoryRepo = container.cradle.categoryRepo;

  async getBlogBySlug(blogSlug: string) {
    try {
      const BLOG = await getQueryManager()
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
          "banner.name AS banner_name",
          "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'bio', employee.bio, 'title', employee.title, 'website', employee.website) AS author",
          "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', deducation.course, 'college', deducation.college, 'graduation_year', deducation.graduation_year))), 'doctor_image', media.name) AS doctor",
          "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category_obj",
          "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
        ])
        .addSelect(
          "(select Count((view.id)) from views view where view.viewable_id=blog.id and viewable_type='Blog')",
          "view_count"
        )
        .leftJoin(Slug, "slug", "slug.slug = :blogSlug", { blogSlug })
        .leftJoin(Employee, "employee", "employee.id=blog.author_id")
        .leftJoin(Doctor, "doctor", "doctor.id=blog.reviewed_by")
        .leftJoin(
          DoctorEducation,
          "deducation",
          "deducation.doctor_id=doctor.id"
        )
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
        .innerJoin(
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
        .leftJoin(
          Media,
          "media",
          "media.entity_id = doctor.id AND media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
        )
        .where("blog.status_id = 1")
        .andWhere(
          "slug.sluggable_id = blog.id and slug.sluggable_type = 'Blog'"
        )
        .getRawOne();

      return BLOG;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
}

export default BlogRepository;
