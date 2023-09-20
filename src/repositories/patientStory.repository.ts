import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { Categorizable, Employee, Media, PatientStory, Slug } from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";

class PatientStoryRepository {
  async getPatientStoryListing(pageOptionsDto: PageOptionsDto) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.PATIENT_STORY_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.PATIENT_STORY, this.getPatientStoryListing.name);
        
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.PATIENT_STORY, this.getPatientStoryListing.name);
        
        const patientStoryList = getQueryManager()
          .createQueryBuilder(PatientStory, "patientStory")
          .select([
            "patientStory.id AS id",
            "patientStory.title AS title",
            "patientStory.description AS description",
            "patientStorySlug.slug AS slug",
            "patientStory.age AS age",
            "patientStory.gender AS gender",
            "media.name AS banner",
            "patientStory.status_id AS status_id",
            "patientStory.created_at AS created_at",
            "patientStory.updated_at AS updated_at",
            "patientStory.deleted_at AS deleted_at",
            "JSON_OBJECT('id', patientStory.author_id, 'first_name', author.first_name,'last_name', author.last_name) AS author",
          ])
          .innerJoin(
            Slug,
            "patientStorySlug",
            "patientStorySlug.sluggable_type = 'PatientStory' AND patientStorySlug.sluggable_id = patientStory.id"
          )
          .leftJoin(Employee, "author", "author.id = patientStory.author_id")
          .leftJoin(
            Media,
            "media",
            "media.entity_id = patientStory.id AND media.entity_type = 'PatientStory' AND media.purpose = 'patient_story_banner'"
          );

        const patientStories: any = await patientStoryList
          .where("patientStory.status_id = 1")
          .orderBy("patientStory.created_at", "DESC")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .getRawMany();

        const total = await patientStoryList.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });

        await redisClient.set(
          `${REDIS_KEYS.PATIENT_STORY_LISTING}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`,
          JSON.stringify(new PageDto(patientStories, pageMetaDto)),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );
        
        return new PageDto(patientStories, pageMetaDto);
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
  async getRelatedPatientStories(categoryIds: number[]) {
    try {
      if (categoryIds.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_PATIENT_STORIES}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.PATIENT_STORY, this.getRelatedPatientStories.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.PATIENT_STORY,
            this.getRelatedPatientStories.name
          );
          const patientStories = await getQueryManager()
            .createQueryBuilder(PatientStory, "patientStory")
            .select([
              "patientStory.id AS id",
              "patientStory.title AS title",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Categorizable,
              "categorizable",
              "categorizable.categorizable_id = patientStory.id AND categorizable.categorizable_type = 'PatientStory'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = patientStory.id AND slug.sluggable_type = 'PatientStory'"
            )
            .where(
              "categorizable.category_id IN (:...categoryIds) AND patientStory.status_id = 1",
              { categoryIds }
            )
            .limit(10)
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.RELATED_PATIENT_STORIES}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`,
            JSON.stringify(patientStories),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
          return patientStories;
        }
      }
      return [];
    } catch (error) {
      throw error;
    }
  }

  async getPatientStoryBySlug(patientStorySlug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.PATIENT_STORY_PAGE}:${ASSISTED_KEYS.PATIENT_STORY_SLUG}#${patientStorySlug}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.PATIENT_STORY, this.getPatientStoryBySlug.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.PATIENT_STORY, this.getPatientStoryBySlug.name);
        const patientStory = await getQueryManager()
          .createQueryBuilder(PatientStory, "patient_story")
          .select([
            "patient_story.title AS title",
            "patient_story.id AS id",
            "patient_story.description AS description",
            "slug.slug AS slug",
            "patient_story.updated_at AS updated_at",
            "patient_story.created_at AS created_at",
            "banner.name AS banner_name",
            "patient_story.body AS body",
            "patient_story.author_type AS author_type",
            "JSON_OBJECT('first_name', employee.first_name, 'last_name', employee.last_name, 'title', employee.title) AS author",
            "JSON_ARRAYAGG(JSON_OBJECT( 'name', category.name, 'slug', category_slug.slug, 'id', category.id)) AS CATEGORY",
            "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
            "JSON_OBJECT('name', facility.name, 'type', facility.type, 'about', facility.about, 'address_line', facility.address_line, 'additional_address_line', facility.additional_address_line, 'landmark', facility.landmark, 'established_in', facility.established_in, 'city', city.name, 'area', area.name, 'slug', facility_slug.slug ) AS facility",
            "JSON_OBJECT( 'first_name', doctor.first_name, 'last_name', doctor.last_name, 'title', doctor.title_name, 'url', doctor.website, 'bio', doctor.bio, 'gender', doctor.gender, 'slug', doctor_slug.slug, 'start_year', doctor.start_year) AS doctor",
            "media",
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

          .leftJoin(
            "patient_story.taggable",
            "taggable",
            "taggable.taggable_type = 'PatientStory'"
          )
          .leftJoin("taggable.tag", "tag")
          .leftJoin(
            "patient_story.patient_story_owners",
            "facility_patient_story_owners",
            "facility_patient_story_owners.patient_story_owner_type = 'Facility'"
          )
          .leftJoin("facility_patient_story_owners.facility", "facility")
          .leftJoin(
            Slug,
            "facility_slug",
            "facility_slug.sluggable_id = facility.id AND facility_slug.sluggable_type = 'Facility'"
          )
          .leftJoin(
            "patient_story.patient_story_owners",
            "doc_patient_story_owners",
            "doc_patient_story_owners.patient_story_owner_type = 'Doctor'"
          )
          .leftJoin("doc_patient_story_owners.doctor", "doctor")
          .leftJoin(
            Slug,
            "doctor_slug",
            "doctor_slug.sluggable_id = doctor.id AND doctor_slug.sluggable_type = 'Doctor'"
          )
          .leftJoin("facility.city", "city")
          .leftJoin("facility.area", "area")
          .leftJoin(
            "patient_story.media",
            "banner",
            "banner.entity_type = 'Patient Story' AND banner.purpose = 'patient_story_banner'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .where("patient_story.status_id = 1")
          .andWhere(
            "slug.sluggable_id = patient_story.id and slug.sluggable_type = 'PatientStory'"
          )
          .getRawOne();

        await redisClient.set(
          `${REDIS_KEYS.PATIENT_STORY_PAGE}:${ASSISTED_KEYS.PATIENT_STORY_SLUG}#${patientStorySlug}`,
          JSON.stringify(patientStory),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return patientStory;
      }
    } catch (error: any) {
      handleDbException;
    }
  }
}
export default PatientStoryRepository;
