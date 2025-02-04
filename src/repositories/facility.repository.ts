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
} from "../entity";
import { container } from "../loaders/container";
import { Page } from "../entity/page.entity";
import { FACILITY_LISTING_TYPE } from "../utils/listingType.util";
import { InternalException } from "../exceptions";
import { redisClient } from "../loaders/redis";
import {
  FACILITY_TYPE,
  REVIEW_ENTITY_TYPE,
} from "../utils/enums/facilityType.enum";
import { Review } from "../entity/review.entity";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { GetAreaEntity, GetCategoryEntity } from "../types/GetEntity.type";
import { sendRedisResponse } from "../utils/index.util";
import LooseObject from "../types/LooseObject";
import { Actionables } from "../entity/actionables.entity";
import { FilteringObj } from "../utils/type";
import moment from "moment";
import { FacilityWidgetKeys } from "../entity/facilityWidgetKeys";
import { FacilityProfileTranslation } from "../entity/facilityProfileTranslation.entity";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { DoctorWidgetKeys } from "../entity/doctorWidgetKeys";

class FacilityRepository {
  protected categoryRepo = container.cradle.categoryRepo;
  protected countryRepo = container.cradle.countryRepository;

  async addReview(facilityId: number | undefined, body: Review) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(Review)
        .values({
          entity_id: facilityId,
          entity_type: REVIEW_ENTITY_TYPE.FACILITY,
          review: body.review,
          full_name: body.full_name,
          service_id: body.service_id,
          anonymity: body.anonymity,
          rating: body.rating,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getProfileForDoctorsListing(
    _customPage: Page | undefined,
    facilitySlug: string
  ) {
    try {
      if (facilitySlug) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.DOCTOR_LISTING_FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_SLUG}#${facilitySlug}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getProfileForDoctorsListing.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getProfileForDoctorsListing.name);

          const facilityProfile = await getQueryManager()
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
          this.parseJSONFields(facilityProfile);

          await redisClient.set(
            `${REDIS_KEYS.DOCTOR_LISTING_FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_SLUG}#${facilitySlug}`,
            JSON.stringify(facilityProfile),
            {
              EX: EXPIRY.SEVEN_DAYS, //7 days
            }
          );

          return facilityProfile;
        }
      }

      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getFacilityReviews(facilityId: number) {
    try {
      if (facilityId) {
        const redisKey = `${REDIS_KEYS.FACILITY_REVIEWS}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getFacilityReviews.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getFacilityReviews.name);
          let reviews = await getQueryManager()
            .createQueryBuilder(Review, "review")
            .select([
              "review.full_name AS full_name",
              "review.review AS review",
              "review.anonymity AS anonymity",
              "review.rating AS rating",
              "DATE_FORMAT(review.created_at, '%d/%m/%Y') AS created_at",
              "service.name AS service_name",
            ])
            .leftJoin(Service, "service", "service.id = review.service_id")
            .where(
              "review.entity_id = :facilityId AND review.entity_type = :type",
              { facilityId, type: REVIEW_ENTITY_TYPE.FACILITY }
            )
            .andWhere("review.status_id = 1")
            .orderBy("review.created_at", "DESC")
            .getRawMany();

          if (reviews && reviews.length > 0)
            await redisClient.set(redisKey, JSON.stringify(reviews), {
              EX: EXPIRY.ONE_DAY, // 1 day
            });
          return reviews;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error.message);
    }
  }

  async getDoctorsOfFacility(
    facilityId: number | undefined
  ): Promise<LooseObject[]> {
    try {
      let result: LooseObject[] = [];

      if (facilityId) {
        const redisKey = `${REDIS_KEYS.FACILITY_DOCTORS}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getDoctorsOfFacility.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getDoctorsOfFacility.name);

          let doctors = await getQueryManager()
            .createQueryBuilder(DoctorVisit, "docVisit")
            .select([
              "doctor.id AS id",
              "doctor.title_name AS title_name",
              "doctor.first_name AS first_name",
              "doctor.last_name AS last_name",
              "doctor.website AS url",
              "doctor.gender AS gender",
              "doctor.phone AS calling_number",
              "doctor.call_now_status AS call_now_status",
              "doctor.book_appointment_status AS book_appointment_status",
              "doctor.verified_at AS verified_at",
              "doctor.start_year AS start_year", 
              "docVisit.fee AS fee",
              "docVisit.on_call AS on_call",
              "docVisit.visiting_hours AS visiting_hours",
              "slug.slug AS slug",
              "media.name AS media",
              "JSON_ARRAYAGG(`spec`.`adjective`) AS specializations",
              "JSON_ARRAYAGG(docedu.course) AS educations",
              "doctor.promotion AS promotion",
              "doctor.whatsapp_number AS whatsapp_number",
            ])
            .innerJoin(Doctor, "doctor", "doctor.id = docVisit.doctor_id")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = doctor.id AND slug.sluggable_type ='Doctor'"
            )
            .leftJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_id = doctor.id AND specOwner.specialization_owners_type = 'Doctor'"
            )
            .leftJoin(
              Specialization,
              "spec",
              "spec.id = specOwner.specialization_id"
            )
            .leftJoin(
              Media,
              "media",
              "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
            )
            .leftJoin(DoctorEducation, "docedu", "doctor.id = docedu.doctor_id")
            .where("docVisit.facility_id = :facilityId", { facilityId })
            .andWhere("doctor.status_id = 1")
            .groupBy("doctor.id")
            .limit(10)
            .getRawMany();
          doctors.forEach((obj) => this.parseJSONFields(obj));

          if (doctors.length > 0) result = doctors;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getNearbyFacilitiesOfProfile(type: string, cityId: number) {
    try {
      if (type && cityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.NEARBY_FACILITIES}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.FACILITY_TYPE}:${type}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getNearbyFacilitiesOfProfile.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getNearbyFacilitiesOfProfile.name);

          let nearbyFacilities = await getQueryManager()
            .createQueryBuilder(Facility, "facility")
            .select([
              "facility.id AS id",
              "facility.name AS name",
              "slug.slug AS slug",
            ])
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
              `(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id) >= 3`
            )
            .limit(10)
            .getRawMany();

          if (nearbyFacilities.length < 8) {
            nearbyFacilities = [
              ...nearbyFacilities,
              ...(await getQueryManager()
                .createQueryBuilder(Facility, "facility")
                .select([
                  "facility.id AS id",
                  "facility.name AS name",
                  "slug.slug AS slug",
                ])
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
                  `(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id) >= 50`
                )
                .limit(10)
                .getRawMany()),
            ];
          }

          await redisClient.set(
            `${REDIS_KEYS.NEARBY_FACILITIES}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.FACILITY_TYPE}:${type}`,
            JSON.stringify(nearbyFacilities),
            {
              EX: EXPIRY.FOURTEEN_DAYS, //30 days
            }
          );

          return nearbyFacilities;
        }
      }

      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorCategoryLinks(facilityId: number) {
    try {
      if (facilityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.DOCTOR_CATEGORIES}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getDoctorCategoryLinks.name);
          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getDoctorCategoryLinks.name);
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
            `${REDIS_KEYS.DOCTOR_CATEGORIES}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`,
            JSON.stringify(categories),
            {
              EX: EXPIRY.FOURTEEN_DAYS, // 15 days
            }
          );
          return categories;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async searchFacilityById(id: string) {
    try {
      if (id) {
        const redisKey = `${REDIS_KEYS.SEARCH_FACILITIES}:${ASSISTED_KEYS.FACILITY_ID}#${id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchFacilityById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchFacilityById.name);
          const result = await getQueryManager()
            .createQueryBuilder(Facility, "facility")
            .select([
              "facility.id AS id",
              "facility.name AS name",
              "facility.type AS type",
              "media.name AS media",
              "facility.emergency_number AS emergency_number",
              "fphone.phone AS phone",
              "facility.gmb_review_url AS gmb_review_url",
            ])
            .leftJoin(
              Media,
              "media",
              "media.entity_id = facility.id AND media.entity_type = 'Facility'"
            )
            .leftJoin("facility.phones", "fphone")
            .where("facility.id = :id", { id })
            .getRawOne();
          if (result)
            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.SEVEN_DAYS, //30 days
            });

          return result || {};
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getFacilityRatings(facilityId: number) {
    try {
      if (facilityId) {
        const cacheKey = `${REDIS_KEYS.FACILITY_RATINGS}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`;
        const cacheResults = await redisClient.get(cacheKey);

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getFacilityRatings.name);
          const ratings = JSON.parse(cacheResults);
          ratings.average_rating = parseFloat(ratings.average_rating);
          ratings.rating_count = parseFloat(ratings.rating_count); // Convert to float
          return ratings;
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getFacilityRatings.name);
          let ratings = await getQueryManager()
            .createQueryBuilder(Review, "review")
            .select([
              "ROUND(AVG(review.rating),1) AS average_rating",
              "COUNT(review.id) AS rating_count",
            ])
            .where(
              "review.entity_id = :facilityId AND review.entity_type = :type",
              { facilityId, type: REVIEW_ENTITY_TYPE.FACILITY }
            )
            .getRawOne();

          if (ratings) {
            ratings.average_rating = parseFloat(ratings.average_rating);
            ratings.rating_count = parseFloat(ratings.rating_count); // Convert to float

            await redisClient.set(cacheKey, JSON.stringify(ratings), {
              EX: EXPIRY.ONE_DAY, // 1 day
            });
          }

          return ratings;
        }
      }
      return {};
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorsOfFacilityProfile(
    facilityId: number | undefined,
    category: { id: number; slug: string } | null,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      let key: string;
      if (category?.id) {
        key = `${REDIS_KEYS.DOCTOR_LISTING_FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto?.page}`;
      } else {
        key = `${REDIS_KEYS.DOCTOR_LISTING_FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto?.page}`;
      }
      const cacheResults = await redisClient.get(key);

      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.getDoctorsOfFacilityProfile.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.getDoctorsOfFacilityProfile.name);

        let doctors = getQueryManager()
          .createQueryBuilder(DoctorVisit, "dv")
          .select([
            "doctor.id AS id",
            "doctor.first_name AS first_name",
            "doctor.title_name AS title_name",
            "doctor.last_name AS last_name",
            "doctor.website AS url",
            "doctor.info AS info",
            "doctor.gender AS gender",
            "doctor.phone AS calling_number",
            "doctor.start_year AS start_year",
            "doctor.call_now_status AS call_now_status",
            "doctor.book_appointment_status AS book_appointment_status",
            "dv.fee AS fee",
            "dv.on_call AS on_call",
            "dv.visiting_hours AS visiting_hours",
            "slug.slug AS slug",
            "media.name AS media",
            "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
            "JSON_ARRAYAGG(docedu.course) AS educations",
            "city.id AS city_id",
            "doctor.whatsapp_number AS whatsapp_number",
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
          .leftJoin(DoctorEducation, "docedu", "doctor.id = docedu.doctor_id")
          .leftJoin(City, "city", "city.id = doctor.city_id");

        if (category?.id) {
          const specializationIds =
            await this.categoryRepo.getSpecializationIdsByCategoryId(
              category.id
            );
          if (specializationIds.length > 0)
            doctors = doctors
              .leftJoin(
                SpecializationOwner,
                "so",
                "so.specialization_owners_id = doctor.id AND so.specialization_owners_type = 'Doctor' AND so.specialization_id IN (:...specializationIds)",
                { specializationIds }
              )
              .innerJoin(
                Specialization,
                "spec",
                "spec.id = so.specialization_id"
              )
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
        doctors = doctors
          .where("dv.facility_id = :facilityId", { facilityId })
          .andWhere("doctor.status_id = 1")
          .groupBy("doctor.id");

        const total = (await doctors.getRawMany()).length;
        let result = await doctors
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .getRawMany();
        result.forEach((obj) => this.parseJSONFields(obj));
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });

        await redisClient.set(
          key,
          JSON.stringify(new PageDto(result, pageMetaDto)),
          {
            EX: EXPIRY.ONE_DAY, // 1 day
          }
        );

        return new PageDto(result, pageMetaDto);
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  parseJSONFields(obj) {
    for (const key in obj) {
      if (typeof obj[key] === "string") {
        try {
          obj[key] = JSON.parse(obj[key]);
        } catch (error) {
          // Do nothing if parsing fails
        }
      }
    }
  }

  async getFacilityByUUIDKey(facilityKey: string) {
    try {
      if (facilityKey) {
        const redisKey = `${REDIS_KEYS.FACILITY_WIDGET_KEY}:${ASSISTED_KEYS.KEY}#${facilityKey}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          return JSON.parse(cacheResults);
        } else {
          const result = await getQueryManager()
            .createQueryBuilder(FacilityWidgetKeys, "facilityWidgetKeys")
            .select([
              "facilityWidgetKeys.facility_id AS facility_id",
              "facility.organisation_id AS organisation_id",
              "city",
              // "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'name', facility.name, 'city', facility_city.name, 'area', facility_area.name)) AS facilities",
              "facility_city",
              "facility_area",
              "media.name AS media",
              "slug.slug AS slug",
              "city_slug.slug AS city_slug",
            ])
            .innerJoin(
              Facility,
              "facility",
              "facility.id = facilityWidgetKeys.facility_id"
            )
            .leftJoin(
              "facility.media",
              "media",
              "media.entity_id = facility.id AND media.entity_type = 'Facility' AND media.purpose = 'logo'"
            )
            .leftJoin(City, "city", "city.id = facility.city_id")
            .leftJoin(
              Slug,
              "city_slug",
              "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = facility.id AND slug.sluggable_type = 'Facility'"
            )
            .leftJoin(
              City,
              "facility_city",
              "facility_city.id = facility.city_id"
            )
            .leftJoin(
              Area,
              "facility_area",
              "facility_area.id = facility.area_id"
            )
            .where("facilityWidgetKeys.key = :facilityKey", { facilityKey })
            .getRawOne();
          this.parseJSONFields(result);
          if (result)
            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.TWO_DAYS,
            });

          return result;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAllFacilitiesByOrganisationId(
    organizationId: number,
    facilityId?: number
  ) {
    try {
      let result: any = getQueryManager()
        .createQueryBuilder(Facility, "facility")
        .select([
          "facility.id AS id",
          "facilityWidgetKeys.key AS widget_key",
          "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'name', facility.name)) AS facilities",
          "JSON_ARRAYAGG(JSON_OBJECT('id', doctor.id, 'first_name', doctor.first_name, 'middle_name', doctor.middle_name, 'last_name', doctor.last_name, 'widget_key', doctorWidgetKeys.key)) AS doctors",
        ])
        .leftJoin(
          FacilityWidgetKeys,
          "facilityWidgetKeys",
          "facilityWidgetKeys.facility_id = facility.id"
        )
        .innerJoin(DoctorVisit, "dv", "dv.facility_id = facility.id")
        .innerJoin(Doctor, "doctor", "doctor.id = dv.doctor_id")
        .leftJoin(
          DoctorWidgetKeys,
          "doctorWidgetKeys",
          "doctorWidgetKeys.doctor_id = dv.doctor_id"
        )
        .where("facility.organisation_id = :organizationId", {
          organizationId,
        });

      if (facilityId) {
        result.andWhere("facility.id = :facilityId", {
          facilityId,
        });
      }

      result = await result
        .groupBy("facility.id, facilityWidgetKeys.key")
        .getRawMany();

      result.forEach((obj) => this.parseJSONFields(obj));

      if (result) return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getFacilityListedUrls(facilityId: number) {
    try {
      const stringifiedFacilityId = JSON.stringify(facilityId);
      const res = await getQueryManager()
        .createQueryBuilder(Page, "pages")
        .select("JSON_ARRAYAGG(pages.url) as url")
        .where(
          "JSON_CONTAINS(json_extract(meta_data, '$.ordered_facilities[*].id'), :facilityId)",
          { facilityId: stringifiedFacilityId }
        )
        .andWhere("pages.is_active = 1")
        .getRawOne();
      this.parseJSONFields(res);
      return res;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getFacilityActionables(
    facilityId: number,
    buttonType: string | null,
    filteringObj: FilteringObj,
    url?: string | null,
    customUrls?: any
  ) {
    try {
      let actionablesQB = freegetQueryManager()
        .createQueryBuilder(Actionables, "actionables")
        .select("actionables.id")
        .where(
          "actionables.entity_id = :facilityId AND actionables.entity_type = :type",
          { facilityId, type: _.startCase(ENTITY.FACILITY.toLowerCase()) }
        );

      if (buttonType) {
        actionablesQB = actionablesQB.andWhere(
          "actionables.button_type = :buttonType",
          { buttonType }
        );
      }

      if (url) {
        actionablesQB = actionablesQB.andWhere(`actionables.url LIKE :url`, {
          url: `%${url}`,
        });
      }

      if (customUrls) {
        customUrls = customUrls
          .map((url) => `actionables.url NOT LIKE '%${url}'`)
          .join(" AND ");
        actionablesQB = actionablesQB.andWhere(`(${customUrls})`);
      }

      let startDate;
      let endDate;
      if (filteringObj.date) {
        startDate = moment(filteringObj.date)
          .startOf("month")
          .format("YYYY-MM-DD HH:mm:ss");

        endDate = moment(filteringObj.date)
          .endOf("month")
          .format("YYYY-MM-DD HH:mm:ss");
        // } else {
        //   startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");

        //   endDate = moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");
        // }
        actionablesQB = actionablesQB
          .andWhere(`actionables.created_at >= '${startDate}'`)
          .andWhere(`actionables.created_at <= '${endDate}'`);
      }

      if (filteringObj?.start_date) {
        actionablesQB = actionablesQB.andWhere(
          "actionables.created_at >= :start_date",
          {
            start_date: moment(filteringObj.start_date)
              .startOf("day")
              .format("YYYY-MM-DD HH:mm:ss"),
          }
        );
      }

      if (filteringObj?.end_date) {
        actionablesQB = actionablesQB.andWhere(
          "actionables.created_at <= :end_date",
          {
            end_date: moment(filteringObj.end_date)
              .endOf("day")
              .format("YYYY-MM-DD HH:mm:ss"),
          }
        );
      }

      const result = await actionablesQB.getRawMany();
      // result.forEach((obj) => this.parseJSONFields(obj));
      return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getOrganizationFacilityActionables(
    facilityIds: any,
    buttonType: string | null,
    filteringObj: FilteringObj,
    url?: string | null,
    customUrls?: any
  ) {
    try {
      let actionablesQB = freegetQueryManager()
        .createQueryBuilder(Actionables, "actionables")
        .select("actionables.id")
        .where(
          "actionables.entity_id IN (:facilityIds) AND actionables.entity_type = :type",
          { facilityIds, type: _.startCase(ENTITY.FACILITY.toLowerCase()) }
        );

      if (buttonType) {
        actionablesQB = actionablesQB.andWhere(
          "actionables.button_type = :buttonType",
          { buttonType }
        );
      }

      if (url) {
        actionablesQB = actionablesQB.andWhere(`actionables.url LIKE :url`, {
          url: `%${url}`,
        });
      }

      if (customUrls) {
        customUrls = customUrls
          .map((url) => `actionables.url NOT LIKE '%${url}'`)
          .join(" AND ");
        actionablesQB = actionablesQB.andWhere(`(${customUrls})`);
      }

      let startDate;
      let endDate;
      if (filteringObj.date) {
        startDate = moment(filteringObj.date)
          .startOf("month")
          .format("YYYY-MM-DD HH:mm:ss");

        endDate = moment(filteringObj.date)
          .endOf("month")
          .format("YYYY-MM-DD HH:mm:ss");
        // } else {
        //   startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");

        //   endDate = moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");
        // }
        actionablesQB = actionablesQB
          .andWhere(`actionables.created_at >= '${startDate}'`)
          .andWhere(`actionables.created_at <= '${endDate}'`);
      }

      if (filteringObj?.start_date) {
        actionablesQB = actionablesQB.andWhere(
          "actionables.created_at >= :start_date",
          {
            start_date: moment(filteringObj.start_date)
              .startOf("day")
              .format("YYYY-MM-DD HH:mm:ss"),
          }
        );
      }

      if (filteringObj?.end_date) {
        actionablesQB = actionablesQB.andWhere(
          "actionables.created_at <= :end_date",
          {
            end_date: moment(filteringObj.end_date)
              .endOf("day")
              .format("YYYY-MM-DD HH:mm:ss"),
          }
        );
      }

      const result = await actionablesQB.getRawMany();

      // result.forEach((obj) => this.parseJSONFields(obj));
      return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationsOfFacility(facilityId: number): Promise<string[]> {
    try {
      if (facilityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FACILITY_SPECIALIZATION_NAME}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getSpecializationsOfFacility.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getSpecializationsOfFacility.name);

          const specializations: { name: string }[] = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "specOwner")
            .where(
              "specOwner.specialization_owners_id = :facilityId and specOwner.specialization_owners_type = 'Facility'",
              { facilityId }
            )
            .leftJoin(
              Specialization,
              "spec",
              "spec.id = specOwner.specialization_id"
            )
            .select(["spec.name AS name"])
            .getRawMany();

          let result = specializations?.map((spec) => {
            return spec.name;
          });

          await redisClient.set(
            `${REDIS_KEYS.FACILITY_SPECIALIZATION_NAME}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return result;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getSpecializationsOfFacilityByFacilityId(facilityId: number) {
    try {
      if (facilityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FACILITY_SPECIALIZATION_OBJECT}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.FACILITY,
            this.getSpecializationsOfFacilityByFacilityId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.FACILITY,
            this.getSpecializationsOfFacilityByFacilityId.name
          );

          const specializations: { name: string }[] = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "specOwner")
            .select(["spec.id AS id", "spec.name AS name", "slug.slug AS slug"])
            .where(
              "specOwner.specialization_owners_id = :facilityId and specOwner.specialization_owners_type = 'Facility'",
              { facilityId }
            )
            .leftJoin(
              Specialization,
              "spec",
              "spec.id = specOwner.specialization_id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = spec.id AND slug.sluggable_type = 'Specialization'"
            )
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.FACILITY_SPECIALIZATION_OBJECT}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`,
            JSON.stringify(specializations),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return specializations;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getServicesOfFacilityByFacilityId(facilityId: number) {
    try {
      if (facilityId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FACILITY_SERVICE_OBJECT}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`
        );

        if (cacheResults) {
          logCacheHit(
            ENTITY.FACILITY,
            this.getServicesOfFacilityByFacilityId.name
          );

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.FACILITY,
            this.getServicesOfFacilityByFacilityId.name
          );

          const services: { name: string }[] = await getQueryManager()
            .createQueryBuilder(ServiceProvider, "serviceProvider")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .where(
              "serviceProvider.service_providers_id = :facilityId and serviceProvider.service_providers_type = 'Facility'",
              { facilityId }
            )
            .leftJoin(
              Service,
              "service",
              "service.id = serviceProvider.service_id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.FACILITY_SERVICE_OBJECT}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`,
            JSON.stringify(services),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return services;
        }
      }

      return [];
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getFacilityAmenity(
    facilityId: number
  ): Promise<{ service: string; category: string }[]> {
    try {
      let result: { service: string; category: string }[] = [];

      if (facilityId) {
        const redisKey = `${REDIS_KEYS.FACILITY_AMENITY}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getFacilityAmenity.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getFacilityAmenity.name);

          let amenities = await getQueryManager()
            .createQueryBuilder(FacilityAmenity, "facility_amenity")
            .select([
              "facility_amenity.name AS service",
              "facility_amenity.type AS category",
            ])
            .where("facility_amenity.facility_id = :facilityId", { facilityId })
            .getRawMany();

          if (amenities?.length > 0) result = amenities;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async relatedQuestions(category: { id: number; name: string; slug: string }) {
    try {
      if (category.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.CATEGORY_NAME}#${category?.name}`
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

          if (category && category?.slug) {
            questionQuery = questionQuery.innerJoin(
              QuestionCategory,
              "qc",
              "qc.category_id = :categoryId AND qc.question_id = question.id",
              { categoryId: category.id }
            );
          }
          let questions = await questionQuery
            .groupBy("question.id")
            .getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.CATEGORY_NAME}#${category?.name}`,
            JSON.stringify(questions),
            {
              EX: EXPIRY.FOURTEEN_DAYS, // 15 days
            }
          );
          return questions;
        }
      }
      return [];
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async profile(facilitySlug: string | null): Promise<LooseObject | null> {
    try {
      let result: LooseObject | null = null;

      if (facilitySlug) {
        const redisKey = `${REDIS_KEYS.FACILITY_DATA}:${ASSISTED_KEYS.FACILITY_SLUG}:${facilitySlug}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.profile.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.profile.name);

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
              "facility.google_map_link AS google_map_link",
              "facility.about AS about",
              "facility.meta_data AS meta_data",
              "facility.country_id AS country_id",
              "country.code AS country_code",
              "fphone.phone AS phone",
              "facility.whatsapp_number AS whatsapp_number",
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
              "facility.youtube_link AS youtube_link",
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
            .andWhere("facility.status_id = 1")
            .getRawOne();
          this.parseJSONFields(facilityProfile);

          if (facilityProfile) result = facilityProfile;

          await redisClient.set(redisKey, JSON.stringify(facilityProfile), {
            EX: EXPIRY.TWO_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getFacilityType(slug: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Facility, "facility")
        .select(["facility.type AS type", "facility.id AS id"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = facility.id AND slug.sluggable_type = 'Facility'"
        )
        .where("slug.slug = :slug", { slug })
        .getRawOne();
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async searchFacilities(keyword: string) {
    try {
      if (keyword) {
        const redisKey = `${REDIS_KEYS.SEARCH_FACILITIES}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchFacilities.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchFacilities.name);
          const result = await getQueryManager()
            .createQueryBuilder(Facility, "facility")
            .select([
              "facility.id AS id",
              "facility.name AS name",
              "facility.type AS type",
              "city.name AS city_name",
              "slug.slug AS slug",
              "area.name AS area_name",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = facility.id AND slug.sluggable_type = 'Facility'"
            )
            .leftJoin("facility.city", "city", "city.id = facility.city_id")
            .leftJoin("facility.area", "area", "area.id = facility.area_id")
            .where("facility.name LIKE :keyword AND facility.status_id = 1", {
              keyword: `${keyword}%`,
            })
            .limit(5)
            .getRawMany();

          result.forEach((obj) => this.parseJSONFields(obj));

          if (result)
            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.SEVEN_DAYS, //30 days
            });

          return result;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async listing(
    customPage: Page | undefined,
    {
      pageType,
      category,
      cityStateCountryId,
      area,
    }: {
      pageType: string;
      category: GetCategoryEntity;
      cityStateCountryId: number;
      area: GetAreaEntity;
    },
    pageOptionsDto: PageOptionsDto,
    isNew = 0
  ) {
    try {
      let key: string = `${REDIS_KEYS.FACILITY_LISTING}`;

      if (category?.id) {
        key += `:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`;
      }

      if (cityStateCountryId) {
        key += `:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${cityStateCountryId}`;
      }

      if (area?.id) {
        key += `:${ASSISTED_KEYS.AREA_ID}#${area.id}`;
      }

      key += `:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;
      if (isNew == 1) {
        await redisClient.del(key);
      }
      const cacheResults = await redisClient.get(key);

      if (cacheResults) {
        logCacheHit(ENTITY.FACILITY, this.listing.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.FACILITY, this.listing.name);

        const queryBuilder = getQueryManager().createQueryBuilder(
          Facility,
          "facility"
        );

        let facilitiesQBuilder = queryBuilder
          .select(["facility.id AS id"])
          .where("facility.status_id = 1");

        let specializationOwnersIds: number[] = [];
        let serviceProvidersIds: number[] = [];

        /** Fetching all facilities (service/specialization) belonging to given category */
        if (category) {
          const serviceSpecializationIds =
            await this.addServicesSpecializationsQuery(customPage, category);

          if (serviceSpecializationIds) {
            specializationOwnersIds =
              serviceSpecializationIds.specializationOwnersIds;
            serviceProvidersIds = serviceSpecializationIds.serviceProvidersIds;
          }
        }

        const facilityIds = [
          ...specializationOwnersIds,
          ...serviceProvidersIds,
        ];

        /** Including (country/state/city/area) filter to query builder */
        switch (true) {
          case [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder = await this.prepareCategoryListingQuery(
              facilitiesQBuilder,
              pageType,
              cityStateCountryId
            );
            break;
          case [
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_STATE_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder =
              await this.prepareHospitalStateOrClinicStateListingQuery(
                facilitiesQBuilder,
                pageType,
                cityStateCountryId
              );
            break;
          case [
            FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder = await this.prepareCityAreaListingQuery(
              facilitiesQBuilder,
              pageType,
              cityStateCountryId,
              area
            );
            break;
          case [
            FACILITY_LISTING_TYPE.HOSPITAL_INDIA.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder =
              await this.prepareHospitalIndiaOrClinicIndiaListingQuery(
                facilitiesQBuilder,
                pageType
              );
            break;
          case [
            FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          ].includes(pageType):
            facilitiesQBuilder =
              await this.prepareHospitalOrClinicCountryListingQuery(
                facilitiesQBuilder,
                pageType,
                cityStateCountryId
              );
            break;
          default:
            throw new InternalException({
              message: "Default case running in switch case!!!",
            });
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

        resultedFacilityIds = resultedFacilityIds.map(
          (facility: { id: number }) => {
            return facility.id;
          }
        );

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
              "facility.google_map_link AS google_map_link",
              "facility.about AS about",
              "fphone.phone AS phone",
              "facility.whatsapp_number AS whatsapp_number",
              "facility.meta_data AS meta_data",
              "media.name AS media",
              "slug.slug AS slug",
              "city.id AS city_id",
              "city.name AS city_name",
              "city_slug.slug AS city_slug",
              "country.name AS country_name",
              "country.code AS country_code",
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
            .leftJoin("slugs", "city_slug", "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'")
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
          facilitiesArr.forEach((obj) => this.parseJSONFields(obj));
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
          key,
          JSON.stringify(new PageDto(facilitiesArr, pageMetaDto)),
          {
            EX: EXPIRY.ONE_DAY,
          }
        );

        return new PageDto(facilitiesArr, pageMetaDto);
      }
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  protected async prepareCategoryListingQuery(
    facilitiesQBuilder,
    pageType: string,
    cityStateCountryId: number
  ) {
    try {
      let facilityType = FACILITY_TYPE.HOSPITAL;
      let listingType = "Country";
      if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_INDIA_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = FACILITY_TYPE.CLINIC;
      }

      if (
        [
          FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        listingType = "City";
      }

      facilitiesQBuilder.andWhere("facility.type = :facilityType", {
        facilityType: _.capitalize(facilityType),
      });

      if (listingType === "Country") {
        facilitiesQBuilder.andWhere("facility.country_id = :countryId", {
          countryId: COUNTRY_ID.INDIA, // for India
        });
      }

      if (listingType === "City") {
        facilitiesQBuilder.andWhere("facility.city_id = :cityId", {
          cityId: cityStateCountryId,
        });
      }
      return facilitiesQBuilder;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  protected async prepareHospitalStateOrClinicStateListingQuery(
    facilitiesQBuilder,
    pageType: string,
    cityStateCountryId: number
  ) {
    try {
      let facilityType = "Hospital";
      if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_STATE_LISTING.valueOf(),
          ,
          FACILITY_LISTING_TYPE.CLINIC_STATE_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      facilitiesQBuilder
        .andWhere("facility.type = :facilityType", { facilityType })
        .innerJoin("facility.city", "city", "city.state_id = :stateId", {
          stateId: cityStateCountryId,
        });
      return facilitiesQBuilder;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  protected async prepareHospitalOrClinicCountryListingQuery(
    facilitiesQBuilder,
    pageType: string,
    cityStateCountryId: number
  ) {
    try {
      let facilityType = "Hospital";
      if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      facilitiesQBuilder
        .andWhere("facility.type = :facilityType", { facilityType })
        .andWhere("facility.country_id = :countryId", {
          countryId: cityStateCountryId,
        });
      return facilitiesQBuilder;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  protected async prepareCityAreaListingQuery(
    facilitiesQBuilder,
    pageType: string,
    cityStateCountryId: number,
    area: GetAreaEntity
  ) {
    try {
      let facilityType = "Hospital";
      if (
        [
          FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
          FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
        ].includes(pageType)
      ) {
        facilityType = "Clinic";
      }

      facilitiesQBuilder.andWhere("facility.type = :facilityType", {
        facilityType,
      });

      if (cityStateCountryId && !area) {
        facilitiesQBuilder.andWhere("facility.city_id = :cityId", {
          cityId: cityStateCountryId,
        });
      } else if (cityStateCountryId && area) {
        if (area?.meta_data?.nearby_localities?.length > 0) {
          // Ids of 5 nearby areas to the main area. Ids are odered in increasing order of distance from main Area.
          const LevelOneNearByAreaIds = area.meta_data.nearby_localities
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
      handleDbException(error);
    }
  }

  protected async prepareHospitalIndiaOrClinicIndiaListingQuery(
    facilitiesQBuilder,
    pageType: string
  ) {
    try {
      let facilityType = "Hospital";
      if ([FACILITY_LISTING_TYPE.CLINIC_INDIA.valueOf()].includes(pageType)) {
        facilityType = "Clinic";
      }
      facilitiesQBuilder
        .andWhere("facility.type = :facilityType", { facilityType })
        .andWhere("facility.country_id = 101"); // for India
      return facilitiesQBuilder;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getCategoriesOfFacility(facility: { id: number }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FACILITY_CATEGORIES}:${ASSISTED_KEYS.FACILITY_ID}#${facility.id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const categories: {
          slug: string;
          name: string;
        }[] = await getQueryManager()
          .createQueryBuilder(Doctor, "doctor")
          .select([
            "slug.slug AS slug",
            "category.name AS name",
            "category.id AS id",
          ])
          .innerJoin(
            DoctorVisit,
            "docVisit",
            "docVisit.doctor_id = doctor.id AND docVisit.facility_id = :facilityId",
            { facilityId: facility.id }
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
        if (categories.length > 0)
          await redisClient.set(
            `${REDIS_KEYS.FACILITY_CATEGORIES}:${ASSISTED_KEYS.FACILITY_ID}#${facility.id}`,
            JSON.stringify(categories),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
        return categories;
      }
    } catch (error) {
      throw error;
    }
  }

  protected async addServicesSpecializationsQuery(
    customPage: Page | undefined,
    category: GetCategoryEntity
  ) {
    try {
      let specializationOwnersIds: number[] = [];
      let serviceProvidersIds: number[] = [];
      if (category) {
        let serviceIds = await this.categoryRepo.getServiceIdsByCategoryId(
          category?.id
        );
        let specializationIds =
          await this.categoryRepo.getSpecializationIdsByCategoryId(
            category?.id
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
      handleDbException(error);
    }
  }

  async getTopFacilities() {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.TOP_FACILITIES}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.QA, this.getTopFacilities.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.QA, this.getTopFacilities.name);
        const topFacilities = await getQueryManager()
          .createQueryBuilder(Facility, "facility")
          .select(["facility.name AS name", "slug.slug AS slug"])
          .innerJoin(
            "facility.slug",
            "slug",
            "slug.sluggable_id = facility.id AND slug.sluggable_type = 'facility'"
          )
          .where(
            `(select COUNT(DISTINCT(dv.doctor_id)) from doctor_visits dv where dv.facility_id = facility.id) >= 150`
          )
          .andWhere("facility.type = 'Hospital'")
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDIS_KEYS.TOP_FACILITIES}`,
          JSON.stringify(topFacilities),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return topFacilities;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getTranslatedFacilityById(
    facilityId: number | undefined,
    lang_code: string
  ): Promise<FacilityProfileTranslation | null> {
    try {
      let result: FacilityProfileTranslation | null = null;

      if (facilityId && lang_code) {
        const redisKey = `${REDIS_KEYS.TRANSLATED_FACILITY_PROFILE}:${ASSISTED_KEYS.FACILITY_ID}#${facilityId}:${ASSISTED_KEYS.LANG_CODE}#${lang_code}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getTranslatedFacilityById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getTranslatedFacilityById.name);
          const translatedFacility = await freegetQueryManager()
            .createQueryBuilder(
              FacilityProfileTranslation,
              "facilityProfileTranslation"
            )
            .select([
              "facilityProfileTranslation.id AS id",
              "facilityProfileTranslation.translation AS translation",
            ])
            .where(
              "facilityProfileTranslation.translatable_type = 'Facility' AND facilityProfileTranslation.translatable_id = :facilityId",
              { facilityId }
            )
            .andWhere("facilityProfileTranslation.language_code = :langCode", {
              langCode: lang_code,
            })
            .getRawOne();

          this.parseJSONFields(translatedFacility);

          if (translatedFacility?.id) {
            result = translatedFacility;
            await redisClient.set(
              redisKey,
              JSON.stringify(translatedFacility),
              {
                EX: EXPIRY.ONE_DAY,
              }
            );
          }
        }
      }
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  // async getFacilityActionables(
  //   facilityId: number,
  //   buttonType: string,
  //   filteringObj: FilteringObj
  // ) {
  //   try {
  //     let actionablesQB = freegetQueryManager()
  //       .createQueryBuilder(Actionables, "actionables")
  //       .select("actionables.id")
  //       .where(
  //         "actionables.entity_id = :facilityId AND actionables.entity_type = :type",
  //         { facilityId, type: _.startCase(ENTITY.FACILITY.toLowerCase()) }
  //       )
  //       .andWhere("actionables.button_type = :buttonType", { buttonType });

  //     let startDate;
  //     let endDate;
  //     if (filteringObj.date) {
  //       startDate = moment(filteringObj.date)
  //         .startOf("month")
  //         .format("YYYY-MM-DD HH:mm:ss");

  //       endDate = moment(filteringObj.date)
  //         .endOf("month")
  //         .format("YYYY-MM-DD HH:mm:ss");
  //     } else {
  //       startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");

  //       endDate = moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");
  //     }
  //     actionablesQB = actionablesQB
  //       .andWhere(`actionables.created_at >= '${startDate}'`)
  //       .andWhere(`actionables.created_at <= '${endDate}'`);

  //     return await actionablesQB.getRawMany();
  //   } catch (error: any) {
  //     handleDbException(error);
  //   }
  // }

  async getFacilityByOrganizationId(id: number, filteringObj: FilteringObj) {
    try {
      let fac = getQueryManager()
        .createQueryBuilder(Facility, "facility")
        .select("facility.id AS id")
        .where("organisation_id = :id", { id });

      if (filteringObj.facility_id) {
        fac = fac.andWhere("facility.id = :facilityId", {
          facilityId: filteringObj.facility_id,
        });
      }

      return await fac.getRawMany();
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getAllFacilities() {
    try {
      const cacheResults = await redisClient.get(`${REDIS_KEYS.ALL_FACILITIES}`);
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const facilities = await getQueryManager()
          .createQueryBuilder(Facility, "facility")
          .select([
            "facility.id AS id",
            "facility.name AS name",
            "facility.type AS type",
            "slug.slug AS slug",
            "city.name AS city"
          ])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = facility.id AND slug.sluggable_type = 'Facility'"
          )
          .leftJoin("facility.city", "city", "city.id = facility.city_id")
          .where("facility.status_id = 1")
          .getRawMany();
  
        await redisClient.set(
          `${REDIS_KEYS.ALL_FACILITIES}`,
          JSON.stringify(facilities),
          { EX: EXPIRY.ONE_DAY }
        );
  
        return facilities;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default FacilityRepository;
