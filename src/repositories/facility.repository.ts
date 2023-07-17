import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import {
  Answer,
  Area,
  Categorizable,
  Category,
  City,
  Doctor,
  DoctorEducation,
  DoctorVisit,
  Facility,
  FacilityAmenity,
  Media,
  Question,
  QuestionCategory,
  Service,
  ServiceProvider,
  Slug,
  Specialization,
  SpecializationOwner,
  State,
} from "../entity";
import { container } from "../loaders/container";
import { Page } from "../entity/page.entity";
import DbException from "../exceptions/Db.exception";
import { FacilityRating } from "../entity/facilityRating.entity";
import { FACILITYLISTINGTYPE } from "../utils/listingType.util";
import { InternalException } from "../exceptions";
import { FacilityReview } from "../entity/facilityReview.entity";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";
import { redisClient } from "../loaders/redis";

class FacilityRepository {
  protected categoryRepo = container.cradle.categoryRepo;

  async getFacilityByTag(tag: string, id: number, categoryIds: number[]) {
    try {
      return getQueryManager()
        .createQueryBuilder(City, "city")
        .select([
          "city.name AS name",
          "slug.slug AS city_slug",
          "category_slug.slug AS category_slug",
          "category.name AS category_name",
        ])
        .where("city.name=:name and city.id=:id", {
          name: tag,
          id: id,
        })
        .leftJoin("city.slug", "slug", "slug.sluggable_type = 'City'")
        .leftJoin(
          Slug,
          "category_slug",
          "category_slug.sluggable_id IN (:...categoryIds) and category_slug.sluggable_type = 'Category'",
          { categoryIds }
        )
        .leftJoin("category_slug.category", "category")
        .limit(8)
        .getRawMany();
    } catch (e: any) {
      throw new DbException({ message: e?.message });
    }
  }

  async getProfileForDoctorsListing(_customPage: Page, facilitySlug: string) {
    try {
      const facilityProfile = getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select([
          "facility.id AS id",
          "facility.type AS type",
          "facility.name AS name",
          "facility.established_in AS established_in",
          "facility.status_id AS status_id",
          "facility.beds AS beds",
          "facility.ambulance AS ambulance",
          "facility.city_id AS city_id",
          "facility.area_id AS area_id",
          "facility.emergency_number AS emergency_number",
          "facility.meta_data AS meta_data",
          "fphone.phone AS phone",
          "slug.slug AS slug",
          "city.name AS city_name",
          "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
          "JSON_ARRAYAGG(JSON_OBJECT('name', `media`.`name`, 'purpose', `media`.`purpose`)) AS media",
          "JSON_ARRAYAGG(JSON_OBJECT('name',`accreditator`.`name`,'abbreviation', `accreditator`.`abbreviation`,'url',`accreditator`.`website`,'media',`accreditator`.`media_url`)) AS accreditations",
        ])
        .addSelect(
          "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
          "doctors_count"
        )
        .innerJoin("slug.facility", "facility")
        .leftJoin(
          "facility.media",
          "media",
          "media.entity_id = facility.id AND media.entity_type = 'Facility'"
        )
        .leftJoin("facility.accreditations", "accreditations")
        .leftJoin("accreditations.accreditator", "accreditator")
        .leftJoin("facility.phones", "fphone")
        .leftJoin("facility.area", "area", "area.id = facility.area_id")
        .leftJoin("facility.city", "city", "city.id = facility.city_id")
        .where("slug.slug = :facilitySlug", { facilitySlug })
        .andWhere("facility.status_id = 1")
        .andWhere("slug.sluggable_type = 'Facility'")
        .getRawOne();
      return facilityProfile;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async addReview(facilityId: number, body: FacilityRating & FacilityReview) {
    try {
      const rating = await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(FacilityRating)
        .values({
          facility_id: facilityId,
          rating: body.rating,
          created_at: new Date(),
        })
        .execute();

      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(FacilityReview)
        .values({
          facility_id: facilityId,
          review: body.review,
          full_name: body.full_name,
          service_id: body.service_id,
          anonymity: body.anonymity,
          rating_id: rating?.raw?.insertId,
          created_at: new Date(),
        })
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getFacilityReviews(facilityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FACILITY_REVIEWS}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let reviews = await getQueryManager()
          .createQueryBuilder(FacilityReview, "review")
          .select([
            "JSON_ARRAYAGG(JSON_OBJECT('full_name', review.full_name, 'review', review.review, 'anonymity', review.anonymity, 'service_name', service.name, 'rating', rating.rating , 'created_at', DATE_FORMAT(review.created_at, '%d/%m/%Y'))) AS reviews",
          ])
          .leftJoin(Service, "service", "service.id = review.service_id")
          .leftJoin(FacilityRating, "rating", "rating.id = review.rating_id")
          .where("review.facility_id = :facilityId", { facilityId })
          .orderBy("review.created_at", "DESC")
          .groupBy("review.facility_id")
          .getRawOne();
        if (reviews)
          await redisClient.set(
            `${REDISKEYS.FACILITY_REVIEWS}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`,
            JSON.stringify(reviews),
            {
              EX: 60 * 60 * 24 * 1,
            }
          );
        return reviews;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorsOfProfile(facilityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTORS_FACILITY_PROFILE}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let doctors = await getQueryManager()
          .createQueryBuilder(DoctorVisit, "dv")
          .select([
            "doctor.id AS id",
            "doctor.first_name AS first_name",
            "doctor.last_name AS last_name",
            "doctor.website AS url",
            "doctor.gender AS gender",
            "doctor.phone AS calling_number",
            "dv.fee AS fee",
            "dv.on_call AS on_call",
            "dv.visiting_hours AS visiting_hours",
            "slug.slug AS slug",
            "media.name AS media",
            "JSON_ARRAYAGG(`spec`.`adjective`) AS specializations",
            "JSON_ARRAYAGG(docedu.course) AS educations",
          ])
          .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
          .leftJoin(
            Media,
            "media",
            "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = doctor.id AND slug.sluggable_type ='Doctor'"
          )
          .leftJoin(DoctorEducation, "docedu", "doctor.id = docedu.doctor_id")
          .leftJoin(
            SpecializationOwner,
            "so",
            "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor'"
          )
          .innerJoin(Specialization, "spec", "spec.id = so.specialization_id")
          .where("dv.facility_id = :facilityId", { facilityId })
          .groupBy("doctor.id")
          .limit(9)
          .getRawMany();

        await redisClient.set(
          `${REDISKEYS.DOCTORS_FACILITY_PROFILE}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`,
          JSON.stringify(doctors),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return doctors;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getNearbyFacilitiesOfProfile(
    facilityId: number,
    type: string,
    cityId: number
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.NEARBY_FACILITIES}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}:${ASSISTEDKEYSENUM.FACILITY_TYPE}:${type}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let nearbyFacilities = await getQueryManager()
          .createQueryBuilder(Facility, "facility")
          .select(["facility.name AS name", "slug.slug AS slug"])
          .addSelect(
            "(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
            "doctors_count"
          )
          .innerJoin(
            "facility.slug",
            "slug",
            "slug.sluggable_id = facility.id AND slug.sluggable_type = 'facility'"
          )
          .where(
            "facility.city_id = :cityId AND facility.type = :type AND facility.status_id = 1",
            {
              cityId,
              type,
            }
          )
          .andWhere(
            `(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id) >= 20`
          )
          .andWhere("facility.id != :facilityId", { facilityId })
          .orderBy("doctors_count", "DESC")
          .limit(10)
          .getRawMany();
        if (nearbyFacilities.length < 8) {
          nearbyFacilities = [
            ...nearbyFacilities,
            await getQueryManager()
              .createQueryBuilder(Facility, "facility")
              .select(["facility.name AS name", "slug.slug AS slug"])
              .addSelect(
                "(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
                "doctors_count"
              )
              .innerJoin(
                "facility.slug",
                "slug",
                "slug.sluggable_id = facility.id AND slug.sluggable_type = 'facility'"
              )
              .where(
                "facility.city_id = :cityId AND facility.type = :type AND facility.status_id = 1",
                {
                  cityId,
                  type,
                }
              )
              .andWhere(
                `(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id) >= 20`
              )
              .andWhere("facility.id != :facilityId", { facilityId })
              .orderBy("doctors_count", "DESC")
              .limit(10)
              .getRawMany(),
          ];
        }
        await redisClient.set(
          `${REDISKEYS.NEARBY_FACILITIES}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}:${ASSISTEDKEYSENUM.FACILITY_TYPE}:${type}`,
          JSON.stringify(nearbyFacilities),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return nearbyFacilities;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationBasedLinksOfProfile(
    cityId: number,
    specIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const specializations = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select([
            "specialization.name AS specialization_name",
            "slug.slug AS slug",
          ])
          .innerJoin(
            SpecializationOwner,
            "specOwner",
            "specOwner.specialization_id = specialization.id"
          )
          .innerJoin(
            Doctor,
            "doctor",
            "doctor.id = specOwner.specialization_owners_id AND specOwner.specialization_owners_type = 'Doctor'"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
          )
          .where("doctor.city_id = :cityId", { cityId })
          .andWhere("specOwner.specialization_id IN (:...specIds)", { specIds })
          .groupBy("specialization.name")
          .having("COUNT(DISTINCT doctor.id) > 100")
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}`,
          JSON.stringify(specializations),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );

        return specializations;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationBasedLinksOnCountryBasis(
    country_id: number,
    specIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${country_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let specializations = getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select([
            "specialization.name AS specialization_name",
            "slug.slug AS slug",
          ])
          .innerJoin(
            SpecializationOwner,
            "specOwner",
            "specOwner.specialization_id = specialization.id"
          )
          .innerJoin(
            Doctor,
            "doctor",
            "doctor.id = specOwner.specialization_owners_id AND specOwner.specialization_owners_type = 'Doctor'"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
          )
          .innerJoin(City, "city", "city.id = doctor.city_id")
          .innerJoin(State, "state", "state.id = city.state_id")
          .where("state.country_id = :country_id", { country_id })
          .andWhere("specOwner.specialization_id IN (:...specIds)", { specIds })
          .groupBy("specialization.name");
        if (country_id !== 101)
          specializations.having("COUNT(DISTINCT doctor.id) > 20");
        else {
          specializations.having("COUNT(DISTINCT doctor.id) > 2000");
        }
        const specializationsList = await specializations
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${country_id}`,
          JSON.stringify(specializationsList),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );

        return specializationsList;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCategoryBasedLinksForProfile(
    cityId: number,
    specIds: number[],
    categoryIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.CATEGORY_BASED_LINKS}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const categories: {
          category_name: string;
          slug: string;
        }[] = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select(["category.name AS category_name", "slug.slug AS slug"])
          .innerJoin(
            Categorizable,
            "categorizable",
            "categorizable.category_id = category.id"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .innerJoin(
            SpecializationOwner,
            "specOwner",
            "specOwner.specialization_id = categorizable.categorizable_id"
          )
          .innerJoin(
            Facility,
            "facility",
            "facility.id = specOwner.specialization_owners_id AND specOwner.specialization_owners_type = 'Facility'"
          )
          .where("specOwner.specialization_id IN (:...specIds)", { specIds })
          .andWhere("category.id IN (:...categoryIds)", { categoryIds })
          .groupBy("category.name")
          .having("COUNT(DISTINCT facility.id) > 5")
          .andWhere("facility.type = 'Hospital'")
          .andWhere("category.parent_id IS NULL")
          .andWhere("facility.city_id = :cityId", { cityId })
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.CATEGORY_BASED_LINKS}:${ASSISTEDKEYSENUM.CITY_ID}#${cityId}`,
          JSON.stringify(categories),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );
        return categories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorCategoryLinks(facilityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_CATEGORIES}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const categories = await getQueryManager()
          .createQueryBuilder(Doctor, "doctor")
          .select(["slug.slug AS slug", "category.name AS name"])
          .innerJoin(
            DoctorVisit,
            "docVisit",
            "docVisit.doctor_id = doctor.id AND docVisit.facility_id = :facilityId",
            { facilityId }
          )
          .innerJoin(
            SpecializationOwner,
            "specOwner",
            "specOwner.specialization_owners_id = doctor.id AND specOwner.specialization_owners_type = 'Doctor'"
          )
          .innerJoin(
            Categorizable,
            "categorizable",
            "categorizable.categorizable_id = specOwner.specialization_id AND categorizable.categorizable_type = 'Specialization'"
          )
          .innerJoin(
            Category,
            "category",
            "category.id = categorizable.category_id AND category.parent_id IS NULL"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
          )
          .where("doctor.status_id=1")
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.DOCTOR_CATEGORIES}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`,
          JSON.stringify(categories),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );
        return categories;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getFacilityRatings(facilityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FACILITY_RATINGS}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let ratings = await getQueryManager()
          .createQueryBuilder(FacilityRating, "rating")
          .select([
            "ROUND(AVG(rating.rating),1) AS average_rating",
            "COUNT(rating.id) AS rating_count",
          ])
          .where("rating.facility_id = :facilityId", { facilityId })
          .getRawOne();
        if (ratings) {
          ratings.average_rating = parseFloat(ratings.average_rating);
          ratings.rating_count = parseInt(ratings.rating_count);
          await redisClient.set(
            `${REDISKEYS.FACILITY_RATINGS}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`,
            JSON.stringify(ratings),
            {
              EX: 60 * 60 * 24 * 1,
            }
          );
        }
        return ratings;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorsOfFacilityProfile(
    facilityId: number,
    categoryObj: { category_id: any; slug: { sluggable_id: number } },
    pageOptionsDto: any
  ) {
    try {
      let doctors = getQueryManager()
        .createQueryBuilder(DoctorVisit, "dv")
        .select([
          "doctor.id AS id",
          "doctor.first_name AS first_name",
          "doctor.last_name AS last_name",
          "doctor.website AS url",
          "doctor.info AS info",
          "doctor.gender AS gender",
          "doctor.phone AS calling_number",
          "doctor.start_year AS start_year",
          "dv.fee AS fee",
          "dv.on_call AS on_call",
          "dv.visiting_hours AS visiting_hours",
          "slug.slug AS slug",
          "media.name AS media",
          "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
          "JSON_ARRAYAGG(docedu.course) AS educations",
        ])
        .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
        .leftJoin(
          Media,
          "media",
          "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
        )
        .leftJoin("doctor.doctor_experience", "doctorExperience")

        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = doctor.id AND slug.sluggable_type ='Doctor'"
        )
        .leftJoin(DoctorEducation, "docedu", "doctor.id = docedu.doctor_id");

      if (categoryObj?.category_id) {
        const specializationIds =
          await this.categoryRepo.getCategorySpecializationIds(
            categoryObj?.slug?.sluggable_id
          );

        doctors = doctors
          .leftJoin(
            SpecializationOwner,
            "so",
            "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor' AND so.specialization_id IN (:...specializationIds)",
            { specializationIds }
          )
          .innerJoin(Specialization, "spec", "spec.id = so.specialization_id")
          .addSelect("JSON_ARRAYAGG(spec.name) AS specializations");
      } else {
        doctors
          .leftJoin(
            SpecializationOwner,
            "so",
            "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor'"
          )
          .innerJoin(Specialization, "spec", "spec.id = so.specialization_id")
          .addSelect("JSON_ARRAYAGG(spec.name) AS specializations");
      }
      doctors = doctors.where("dv.facility_id = :facilityId", { facilityId });

      let result = await doctors
        .groupBy("doctor.id")
        .offset(pageOptionsDto?.skip)
        .limit(pageOptionsDto?.perPage)
        .getRawMany();
      const total = await doctors.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      return new PageDto(result, pageMetaDto);
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getSpecializationsOfProfile(facilityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FACILITY_SPECIALIZATION}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const specializations = await getQueryManager()
          .createQueryBuilder(SpecializationOwner, "so")
          .where(
            "so.specialization_owners_id = :facilityId and so.specialization_owners_type = 'Facility'",
            { facilityId }
          )
          .leftJoin(Specialization, "s", "s.id = so.specialization_id")
          .select(["s.name AS name"])
          .getRawMany();
        let result = specializations.map((spec) => {
          return spec.name;
        });
        await redisClient.set(
          `${REDISKEYS.FACILITY_SPECIALIZATION}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`,
          JSON.stringify(specializations),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return result;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getFacilityAmenity(facilityId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FACILITY_AMENITY}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let amenities: any = await getQueryManager()
          .createQueryBuilder(FacilityAmenity, "facility_amenity")
          .select([
            "facility_amenity.name AS service",
            "facility_amenity.type AS category",
          ])
          .where("facility_amenity.facility_id = :facilityId", { facilityId })
          .getRawMany();
        await redisClient.set(
          `${REDISKEYS.FACILITY_AMENITY}:${ASSISTEDKEYSENUM.FACILITY_ID}#${facilityId}`,
          JSON.stringify(amenities),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );
        return amenities;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async relatedQuestions(
    categoryObj: { category_id: number; category_name: string },
    categorySlug: Slug | null
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.RELATED_QUESTIONS}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryObj?.category_id}:${ASSISTEDKEYSENUM.CATEGORY_NAME}:${categoryObj?.category_name}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let questionQuery = getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS body",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "answer.updated_at AS updated_at",
            "slug.slug AS slug",
            "doctor.first_name AS first_name",
            "doctor.last_name AS last_name",
            "docSlug.slug AS docSlug",
            "doctor.title_name AS title_name",
            "answer.body AS answer_body",
            "answer.author_type AS answer_author_type",
            "answer.author_id AS answer_author_id",
            "docSlug.slug AS docSlug",
            "media.name AS media_name",
          ])
          .addSelect(
            "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1)",
            "answers_count"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            Answer,
            "answer",
            `question.id = answer.question_id 
        AND answer.author_type = 'Doctor' 
        AND answer.status_id = 1`
          )
          .leftJoin(Doctor, "doctor", "doctor.id = answer.author_id")
          .leftJoin(
            Slug,
            "docSlug",
            "docSlug.sluggable_id = doctor.id AND docSlug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .where("question.status_id = 1")
          .orderBy("question.updated_at", "DESC");

        if (categoryObj && categorySlug) {
          questionQuery = questionQuery.innerJoin(
            QuestionCategory,
            "qc",
            "qc.category_id = :categoryId AND qc.question_id = question.id",
            { categoryId: categoryObj.category_id }
          );
        }
        let questions = await questionQuery.groupBy("question.id").getRawMany();
        await redisClient.set(
          `${REDISKEYS.RELATED_QUESTIONS}:${ASSISTEDKEYSENUM.CATEGORY_ID}#${categoryObj?.category_id}:${ASSISTEDKEYSENUM.CATEGORY_NAME}:${categoryObj?.category_name}`,
          JSON.stringify(questions),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );
        return questions;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async profile(_customPage: Page, facilitySlug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FACILITY_PROFILE}:${ASSISTEDKEYSENUM.FACILITY_SLUG}:${facilitySlug}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const facilityProfile = await getQueryManager()
          .createQueryBuilder(Slug, "slug")
          .select([
            "facility.id AS id",
            "facility.type AS type",
            "facility.name AS name",
            "facility.status_id AS status_id",
            "facility.established_in AS established_in",
            "facility.website AS website",
            "facility.beds AS beds",
            "facility.ambulance AS ambulance",
            "facility.city_id AS city_id",
            "facility.area_id AS area_id",
            "facility.address_line AS address_line",
            "facility.additional_address_line AS additional_address_line",
            "facility.landmark AS landmark",
            "facility.surrounding AS surrounding",
            "facility.main_content AS main_content",
            "facility.emergency_number AS emergency_number",
            "facility.latitude AS latitude",
            "facility.longitude AS longitude",
            "facility.about AS about",
            "facility.meta_data AS meta_data",
            "facility.country_id AS country_id",
            "fphone.phone AS phone",
            "facility.meta_data AS meta_data",
            "slug.slug AS slug",
            "city.name AS city_name",
            "country.name AS country_name",
            "facility.status_id AS status_id",
            "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
            "coalesce(JSON_ARRAYAGG(JSON_OBJECT('service', `faminity`.`name`, 'category', `faminity`.`type`))) AS amenities",
            "coalesce(JSON_ARRAYAGG(JSON_OBJECT('name', `achievements`.`name`,'year', `achievements`.`year`))) AS achievements",
            "JSON_ARRAYAGG(JSON_OBJECT('name', `media`.`name`, 'purpose', `media`.`purpose`)) AS media",
            "JSON_ARRAYAGG(JSON_OBJECT('method', `payment_method`.`method`)) AS payment_methods",
            "JSON_ARRAYAGG(JSON_OBJECT('name',`accreditator`.`name`,'abbreviation', `accreditator`.`abbreviation`,'url',`accreditator`.`website`,'media',`accreditator`.`media_url`)) AS accreditations",
            "JSON_ARRAYAGG(JSON_OBJECT('title',`pstory`.`title`,'description', `pstory`.`description`,'url',`page`.`url`)) AS patient_stories",
          ])
          .addSelect(
            "(select Count(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
            "doctors_count"
          )
          .innerJoin("slug.facility", "facility")
          .leftJoin("facility.amenities", "faminity")
          .leftJoin("facility.patient_stories", "patientStories")
          .leftJoin(
            "patientStories.patient_stories",
            "pstory",
            "patient_story_owner_type='Facility'"
          )
          .leftJoin(Page, "page", "page.id=pstory.page_id")
          .leftJoin("facility.accreditations", "accreditations")
          .leftJoin("accreditations.accreditator", "accreditator")
          .leftJoin(
            "facility.media",
            "media",
            "media.entity_id = facility.id AND media.entity_type = 'Facility'"
          )
          .leftJoin("facility.phones", "fphone")
          .leftJoin("facility.area", "area", "area.id = facility.area_id")
          .leftJoin("facility.city", "city", "city.id = facility.city_id")
          .leftJoin(
            "facility.country",
            "country",
            "country.id = facility.country_id"
          )
          .leftJoin(
            "facility.achievements",
            "achievements",
            "achievements.facility_id = facility.id"
          )
          .leftJoin(
            "facility.payment_methods",
            "payment_method",
            "payment_method.facility_id = facility.id"
          )
          .where("slug.slug = :facilitySlug", { facilitySlug })
          .andWhere("slug.sluggable_type = 'Facility'")
          .getRawOne();
        await redisClient.set(
          `${REDISKEYS.FACILITY_PROFILE}:${ASSISTEDKEYSENUM.FACILITY_SLUG}:${facilitySlug}`,
          JSON.stringify(facilityProfile),
          {
            EX: 60 * 60 * 24,
          }
        );
        return facilityProfile;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async listing(
    customPage: Page,
    { pageType, category, city_state_country, area },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FACILITY_LISTING}:${ASSISTEDKEYSENUM.CATEGORY_ID}:${category?.category_id}:${category?.category_facility_listing_type}:${ASSISTEDKEYSENUM.COUNTRY_ID_OR_CITY_ID}#${city_state_country}:${ASSISTEDKEYSENUM.AREA_ID}#${area?.id}:${ASSISTEDKEYSENUM.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTEDKEYSENUM.PAGE_TYPE}:${pageType}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const queryBuilder = getQueryManager().createQueryBuilder(
          Facility,
          "facility"
        );

        let facilitiesQBuilder = queryBuilder
          .select(["facility.id AS id"])
          .where("facility.status_id = 1");

        let specializationOwnersIds: number[] = [];
        let serviceProvidersIds: number[] = [];
        /** Fetching all facilities (service/specialization) belonging specified category */
        if (category) {
          const serviceSpecializationIds =
            await this.addServicesSpecializationsQuery(customPage, category);
          specializationOwnersIds =
            serviceSpecializationIds.specializationOwnersIds;
          serviceProvidersIds = serviceSpecializationIds.serviceProvidersIds;
        }

        const facilityIds = [
          ...specializationOwnersIds,
          ...serviceProvidersIds,
        ];

        /** Including (country/state/city/area) filter to query builder */
        switch (true) {
          case [
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder = await this.prepareCategoryListingQuery(
              facilitiesQBuilder,
              pageType,
              city_state_country
            );
            break;
          case [
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_STATE_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_STATE_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder =
              await this.prepareHospitalStateOrClinicStateListingQuery(
                facilitiesQBuilder,
                pageType,
                city_state_country
              );
            break;
          case [
            FACILITYLISTINGTYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_AREA_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_AREA_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder = await this.prepareCityAreaListingQuery(
              facilitiesQBuilder,
              pageType,
              city_state_country,
              area
            );
            break;
          case [
            FACILITYLISTINGTYPE.HOSPITAL_INDIA.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder =
              await this.prepareHospitalIndiaOrClinicIndiaListingQuery(
                facilitiesQBuilder,
                pageType
              );
            break;
          case [
            FACILITYLISTINGTYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.CLINIC_COUNTRY_LISTING.valueOf(),
            FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder =
              await this.prepareHospitalOrClinicCountryListingQuery(
                facilitiesQBuilder,
                pageType,
                city_state_country
              );
            break;
          default:
            throw new InternalException({
              message: "Default case running in switch case!!!",
            });
            break;
        }

        // const FacilitiesData = await facilities.getRawMany();

        /** Ids of facilities belongs to all categories */
        // const FacilityExcludingCategoryIds = _.map(FacilitiesData, "id");

        // /** Including (service/specialization) of specified category filter to query builder */
        // if (category) await this.addServicesSpecializationsQuery(category);

        /** Fetching all facilities which belongs to either specified (country/state/city/area)
         * or (service/specialization) of specified category
         */
        // let facilitiesIds: number[] = [];

        if (category) {
          // facilitiesIds = [
          //   ...FacilityExcludingCategoryIds,
          //   ...this.specializationOwnersIds,
          //   ...this.serviceProvidersIds,
          // ];
          facilitiesQBuilder =
            // getQueryManager()
            //   .createQueryBuilder(Facility, "facility")
            //   .select(["facility.id AS id"])
            facilitiesQBuilder.andWhere("facility.id IN (:...facilityIds)", {
              facilityIds,
            });
        }

        // .andWhere("facility.type = 'Clinic'");

        /** Fetching if there are custom facility listing provided in Custom Page */
        let orderedFacilities: number[] = [];
        let pageMeta = customPage?.meta_data?.ordered_facilities;

        if (pageMeta?.length > 0) {
          orderedFacilities = _.map(pageMeta, "id");
        }

        orderedFacilities = orderedFacilities.reverse();

        if (orderedFacilities?.length > 0) {
          facilitiesQBuilder = facilitiesQBuilder
            .orderBy(`field(facility.id, ${orderedFacilities})`, "DESC")
            .orWhere("facility.id IN (:...orderedFacilities)", {
              orderedFacilities,
            });
        }

        let resultedFacilityIds = await facilitiesQBuilder
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .getRawMany();

        resultedFacilityIds = resultedFacilityIds.map((obj: { id: number }) => {
          return obj.id;
        });

        let facilitiesArr: any = [];
        /** Fetching all the relations for very small number of facilities (default: 10) */
        if (resultedFacilityIds.length > 0) {
          facilitiesArr = getQueryManager()
            .createQueryBuilder(Facility, "facility")
            .select([
              "facility.id AS id",
              "facility.type AS type",
              "facility.name AS name",
              "facility.status_id AS status_id",
              "facility.established_in AS established_in",
              "facility.website AS website",
              "facility.beds AS beds",
              "facility.ambulance AS ambulance",
              "facility.address_line AS address_line",
              "facility.additional_address_line AS additional_address_line",
              "facility.landmark AS landmark",
              "facility.emergency_number AS emergency_number",
              "facility.latitude AS latitude",
              "facility.longitude AS longitude",
              "facility.about AS about",
              "fphone.phone AS phone",
              "facility.meta_data AS meta_data",
              "media.name AS media",
              "slug.slug AS slug",
              "city.name AS city_name",
              "country.name AS country_name",
              "JSON_OBJECT('name', area.name, 'meta_data', area.metadata) AS area",
            ])
            .addSelect(
              "(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id)",
              "doctors_count"
            )
            .leftJoin(
              "facility.media",
              "media",
              "media.entity_id = facility.id AND media.entity_type = 'Facility' AND media.purpose = 'logo'"
            )
            .innerJoin(
              "facility.slug",
              "slug",
              "slug.sluggable_id = facility.id  AND slug.sluggable_type = 'Facility'"
            )
            .leftJoin(
              "facility.phones",
              "fphone",
              "fphone.facility_id = facility.id"
            )
            .leftJoin("facility.area", "area", "area.id = facility.area_id")
            .leftJoin("facility.city", "city", "city.id = facility.city_id")
            .leftJoin(
              "facility.country",
              "country",
              "country.id = facility.country_id"
            );
          // .orderBy(`field(facility.id, ${resultedFacilityIds})`);
          //   .leftJoin(
          //     FacilityAmenity,
          //     "faminity",
          //     "faminity.facility_id = facility.id"
          //   );
          // // .leftJoin("facility.amenities", "faminity");
          if (orderedFacilities.length > 0) {
            facilitiesArr = facilitiesArr.orderBy(
              `field(facility.id, ${resultedFacilityIds})`
            );
          } else {
            facilitiesArr = facilitiesArr.orderBy("doctors_count", "DESC");
          }

          facilitiesArr = await facilitiesArr
            // .orderBy("doctors_count", "DESC")
            .where("facility.id IN (:...resultedFacilityIds)", {
              resultedFacilityIds,
            })
            .andWhere("facility.status_id = 1")
            // .andWhere(
            //   `(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id) >= 1`
            // )
            .groupBy("facility.id")
            .limit(10)
            .getRawMany();

          facilitiesArr = facilitiesArr.map((facility: { id: number }) => {
            return {
              ...facility,
              page_meta: _.find(pageMeta, (meta) => {
                if (facility.id === meta?.id) return true;
              }),
            };
          });
        }
        const total = await queryBuilder.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        await redisClient.set(
          `${REDISKEYS.FACILITY_LISTING}:${ASSISTEDKEYSENUM.CATEGORY_ID}:${category?.category_id}:${category?.category_facility_listing_type}:${ASSISTEDKEYSENUM.COUNTRY_ID_OR_CITY_ID}#${city_state_country}:${ASSISTEDKEYSENUM.AREA_ID}#${area?.id}:${ASSISTEDKEYSENUM.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTEDKEYSENUM.PAGE_TYPE}:${pageType}`,
          JSON.stringify(new PageDto(facilitiesArr, pageMetaDto)),
          {
            EX: 60 * 60 * 24 * 3,
          }
        );
        return new PageDto(facilitiesArr, pageMetaDto);
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message, error });
    }
  }

  protected async prepareCategoryListingQuery(
    facilitiesQBuilder,
    pageType: string,
    city_state_country: Slug
  ) {
    try {
      let facilityType = "Hospital";
      let listingType = "Country";
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      if (
        [
          FACILITYLISTINGTYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        listingType = "City";
      }

      facilitiesQBuilder.andWhere("facility.type = :facilityType", {
        facilityType,
      });

      if (listingType === "Country") {
        facilitiesQBuilder.andWhere("facility.country_id = :countryId", {
          countryId: 101, // for India
        });
      }

      if (listingType === "City") {
        facilitiesQBuilder.andWhere("facility.city_id = :cityId", {
          cityId: city_state_country,
        });
      }
      return facilitiesQBuilder;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareHospitalStateOrClinicStateListingQuery(
    facilitiesQBuilder,
    pageType: string,
    city_state_country: Slug
  ) {
    try {
      let facilityType = "Hospital";
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          ,
          FACILITYLISTINGTYPE.CLINIC_STATE_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      facilitiesQBuilder
        .andWhere("facility.type = :facilityType", { facilityType })
        .innerJoin("facility.city", "city", "city.state_id = :stateId", {
          stateId: city_state_country,
        });
      return facilitiesQBuilder;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareHospitalOrClinicCountryListingQuery(
    facilitiesQBuilder,
    pageType: string,
    city_state_country: Slug
  ) {
    try {
      let facilityType = "Hospital";
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_COUNTRY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      facilitiesQBuilder
        .andWhere("facility.type = :facilityType", { facilityType })
        .andWhere("facility.country_id = :countryId", {
          countryId: city_state_country,
        });
      return facilitiesQBuilder;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareCityAreaListingQuery(
    facilitiesQBuilder,
    pageType: string,
    city_state_country: Slug,
    area: Area
  ) {
    try {
      let cityId = city_state_country;
      let facilityType = "Hospital";
      if (
        [
          FACILITYLISTINGTYPE.CLINIC_CITY_LISTING.valueOf(),
          FACILITYLISTINGTYPE.CLINIC_AREA_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      facilitiesQBuilder.andWhere("facility.type = :facilityType", {
        facilityType,
      });
      if (cityId && !area) {
        facilitiesQBuilder.andWhere("facility.city_id = :cityId", { cityId });
      } else if (cityId && area) {
        if (area?.metadata?.nearby_localities?.length > 0) {
          // Ids of 5 nearby areas to the main area. Ids are odered in increasing order of distance from main Area.
          const LevelOneNearByAreaIds = area.metadata.nearby_localities
            .sort((a: string, b: string) => {
              //sorting in ascending order
              return parseFloat(a) - parseFloat(b);
            })
            .map((obj: { id: number }) => {
              return obj.id;
            });
          let areaIds = [area.id, ...LevelOneNearByAreaIds];

          facilitiesQBuilder.andWhere("facility.area_id In (:...areaIds)", {
            areaIds,
          });
        }
        //in case the meta tag is absent then the else part will be used to display the hospitals only in the area given in the slug
        else {
          facilitiesQBuilder.andWhere("facility.area_id = :areaId", {
            areaId: area.id,
          });
        }
      }
      return facilitiesQBuilder;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async prepareHospitalIndiaOrClinicIndiaListingQuery(
    facilitiesQBuilder,
    pageType: string
  ) {
    try {
      let facilityType = "Hospital";
      if ([FACILITYLISTINGTYPE.CLINIC_INDIA.valueOf()].includes(pageType)) {
        facilityType = "Clinic";
      }
      facilitiesQBuilder
        .andWhere("facility.type = :facilityType", { facilityType })
        .andWhere("facility.country_id = 101"); // for India
      return facilitiesQBuilder;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  protected async addServicesSpecializationsQuery(
    customPage: Page,
    category: {
      category_id: number;
    }
  ) {
    try {
      let specializationOwnersIds: number[] = [];
      let serviceProvidersIds: number[] = [];
      if (category) {
        let serviceIds = await this.categoryRepo.getCategoryServiceIds(
          category?.category_id
        );
        let specializationIds =
          await this.categoryRepo.getCategorySpecializationIds(
            category?.category_id
          );

        serviceIds =
          serviceIds?.concat(
            parseInt(customPage?.meta_data?.query_parameters?.services, 10) ||
              []
          ) || [];
        specializationIds =
          specializationIds?.concat(
            parseInt(
              customPage?.meta_data?.query_parameters?.specializations,
              10
            ) || []
          ) || [];

        if (serviceIds?.length > 0) {
          const ProviderIds = await getQueryManager()
            .createQueryBuilder(ServiceProvider, "sp")
            .select(["sp.service_providers_id AS provider_id"])
            .where("sp.service_id IN (:...serviceIds)", { serviceIds })
            .andWhere("sp.service_providers_type = 'Facility'")
            .getRawMany();

          serviceProvidersIds = ProviderIds.map((obj) => {
            return obj.provider_id;
          });
        }
        if (specializationIds?.length > 0) {
          const OwnerIds = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "so")
            .select(["so.specialization_owners_id AS owner_id"])
            .where("so.specialization_id IN (:...specializationIds)", {
              specializationIds,
            })
            .andWhere("so.specialization_owners_type = 'Facility'")
            .getRawMany();

          specializationOwnersIds = OwnerIds.map((obj) => {
            return obj.owner_id;
          });
        }
      }
      return {
        specializationOwnersIds,
        serviceProvidersIds,
      };
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default FacilityRepository;
