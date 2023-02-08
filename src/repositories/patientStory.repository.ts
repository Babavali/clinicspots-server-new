import { getQueryManager } from "../core/dataLayes/manager";
import { Facility, PatientStory } from "../entity";
// import { container } from "../loaders/container";
import DbException from "../exceptions/Db.exception";

class PatientStoryRepository {
  async getPatientStoryBySlug(patientStorySlug: string) {
    try {
    //   console.log(patientStorySlug);
      const PATIENTSTORY = await getQueryManager()
        .createQueryBuilder(PatientStory, "patient_story")
        .select([
          "patient_story.title AS title",
          "patient_story.id AS id",
          "patient_story.description AS description",
          "slug.slug AS slug",

          "patient_story.updated_at AS updated_at",
          "patient_story.created_at AS created_at",
          //   "banner.name AS banner_name",

          "patient_story.body AS body",
          "patient_story.author_type AS author_type",
          "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author",

        //   "JSON_OBJECT('name', city.name) AS city",
          "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS category_obj",
          "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",

          "JSON_OBJECT('name', patientStoryOwner.name, 'type', patientStoryOwner.type, 'about', patientStoryOwner.about, 'address_line', patientStoryOwner.address_line, 'additional_address_line', patientStoryOwner.additional_address_line, 'landmark', patientStoryOwner.landmark, 'established_in', patientStoryOwner.established_in ) AS facility",
          //        "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'educations', COALESCE(JSON_ARRAYAGG(JSON_OBJECT( 'course', doceducation.course, 'college', doceducation.college, 'graduation_year', doceducation.graduation_year))), 'doctor_image', media.name) AS doctor",
                  "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender) AS doctor",
        ])

        .leftJoin(
          "patient_story.slug",
          "slug",
          "slug.slug = :patientStorySlug",

          { patientStorySlug }
        )
        .leftJoin("patient_story.employee", "employee")

        .leftJoin(
          "patient_story.categorizable",
          "categorizable",
          "categorizable.categorizable_type='PatientStory'"
        )
        .leftJoin("categorizable.category", "category")
        .innerJoin(
          "category.slug",
          "category_slug",
          "category_slug.sluggable_type = 'Category'"
        )
        // .innerJoin(
        //     "facility.slug",
        //     "facility_slug",
        //     "facility_slug.sluggable_type = 'Facility'"
        //   )
        .leftJoin(
          "patient_story.taggable",
          "taggable",
          "taggable.taggable_type='PatientStory'"
        )
        .leftJoin("taggable.tag", "tag")
        .leftJoin("patient_story.patient_story_owners", "patient_story_owners")
        // .leftJoin("patient_story_owners.facility", "facility")
        // .leftJoin("patient_story_owners.doctor", "doctor")

        .leftJoin(
          "patient_story.patient_story_owners",
          "patientStoryOwner",
          "patientStoryOwner.patient_story_owner_type='Facility'"
        )
        .leftJoin(
            "patient_story.patient_story_owners",
            "patientStoryOwnerTwo",
            "patientStoryOwnerTwo.patient_story_owner_type='Doctor'"
            )
            // .leftJoin("patientStoryOwner.patient_stories", "patient_stories")
            // .leftJoin("patientStoryOwner.patient_stories", "patient_stories")
        .where("patient_story.status_id = 1")
        .andWhere(
          "slug.sluggable_id = patient_story.id and slug.sluggable_type = 'PatientStory'"
        )
        .getRawOne();
        //  console.log(PATIENTSTORY);

      return PATIENTSTORY;
    } catch (error: any) {
      throw new DbException({
        message: error?.message,
      });
    }
  }
}
export default PatientStoryRepository;
