// import { container } from "../loaders/container";
import { Cost } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";

class CostRepository {
//   protected categoryRepo = container.cradle.categoryRepo;

  async getCostPage(costSlug: string) {
    try {
       
    //  ( console.log("we are in repo", costSlug))
 
    const COST = await getQueryManager()
    .createQueryBuilder(Cost, "cost")
    .select([
      "cost.costable_id AS idd",
    //   "cost.description AS description",
      "slug.slug AS slug",
      "cost.min as min",
      "cost.max as max",
      "cost.avg as avg",
   
    //   "banner.name AS banner_name",
      "JSON_OBJECT('title', page.title, 'description', page.description, 'url', page.url, 'meta_data', page.meta_data) AS page",
    //   "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",

    //   "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', doceducation.course, 'college', doceducation.college, 'graduation_year', doceducation.graduation_year))), 'doctor_image', media.name) AS doctor",
    //   "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category_obj",
    //   "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
    ])
    .leftJoin("cost.slug", "slug", "slug.slug = :costSlug", { costSlug })
    .leftJoin("cost.page", "page")

    .getRawOne();


    return COST;
} catch (err: any) {
  throw new DbException({
    message: err?.message,
  });
   
}
}
}
export default CostRepository