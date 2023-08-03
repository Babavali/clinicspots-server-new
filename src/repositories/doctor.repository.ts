import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Doctor,
  Area,
  DoctorVisit,
  Facility,
  Service,
  ServiceProvider,
  SpecializationOwner,
  Specialization,
  Media,
  City,
  Page,
  DoctorPhone,
  Slug,
  Answer,
  DoctorCitation,
  Citation,
  Tag,
  Taggable,
  Faq,
  State,
  Question,
  QuestionCategory,
} from "../entity";
import { container } from "../loaders/container";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { DOCTOR_LISTING_TYPE } from "../utils/listingType.util";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { REVIEW_ENTITY_TYPE } from "../utils/enums/facilityType.enum";
import { Review } from "../entity/review.entity";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";

class DoctorRepository {
  protected locationRepo = container.cradle.locationRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected topCityIdsIndia = [2707, 706, 1558, 3659, 4460, 2763, 783, 5583];
  protected topCityIdsTurkey = [40690, 40331, 40349, 40468, 40708];

  async getDoctorById(docId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_ID}#${docId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorById.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorById.name);
        const result = await getQueryManager()
          .createQueryBuilder(Doctor, "doctor")
          .select([
            "doctor.id AS id",
            "doctor.title_name AS title_name",
            "doctor.first_name AS first_name",
            "doctor.last_name AS last_name",
            "slug.slug AS slug",
            "doctor.phone AS phone",
            "doctor.email AS email",
            "doctor.start_year AS start_year",
            "media.name AS media",
            "doctor.status_id AS status_id",
          ])
          .leftJoin(
            Slug,
            "slug",
            "slug.sluggable_id = doctor.id AND slug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            "doctor.media",
            "media",
            "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
          )
          .where("doctor.id = :docId", { docId })
          .getRawOne();
        if (result)
          await redisClient.set(
            `${REDIS_KEYS.DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_ID}#${docId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS, //7 days
            }
          );
        return result;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorReviews(doctorId: number) {
    try {
      let reviews = await getQueryManager()
        .createQueryBuilder(Review, "review")
        .select([
          "JSON_ARRAYAGG(JSON_OBJECT('full_name', review.full_name, 'review', review.review, 'anonymity', review.anonymity, 'service_name', service.name, 'rating', review.rating, 'created_at', DATE_FORMAT(review.created_at, '%d/%m/%Y'))) AS reviews",
        ])
        .leftJoin(Service, "service", "service.id = review.service_id")
        .where("review.entity_id = :doctorId AND review.entity_type =:type", {
          doctorId,
          type: REVIEW_ENTITY_TYPE.DOCTOR,
        })
        .groupBy("review.doctor_id") // Group by doctor_id
        .orderBy("review.created_at", "DESC")
        .getRawOne();

      return reviews;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationsOfCityBySpecializationIds(
    cityId: number,
    specIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`
      );
      if (cacheResults) {
        logCacheHit(
          ENTITY.DOCTOR,
          this.getSpecializationsOfCityBySpecializationIds.name
        );
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(
          ENTITY.DOCTOR,
          this.getSpecializationsOfCityBySpecializationIds.name
        );
        const specializations = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select(["specialization.name AS name", "slug.slug AS slug"])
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
          .having("COUNT(DISTINCT doctor.id) > 3")
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`,
          JSON.stringify(specializations),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );

        return specializations;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getRelatedQuestions(category: {
    id: number;
    name: string;
    slug: string;
  }) {
    try {
      let questionQuery = getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "slug.slug AS slug",
          "doctor.first_name AS first_name",
          "answer.updated_at AS updated_at",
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
          "question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1"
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
        .where("question.status_id = 1 AND answer.status_id = 1")
        .groupBy("question.id")
        .orderBy("question.created_at", "DESC");

      if (category && category?.slug) {
        questionQuery = questionQuery.innerJoin(
          QuestionCategory,
          "questionCategory",
          "questionCategory.category_id = :categoryId AND questionCategory.question_id = question.id",
          { categoryId: category.id }
        );
      }
      let questions = await questionQuery.getRawMany();
      return questions;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSpecializationLinksByLocationOfCountry(
    countryId: number,
    specIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`
      );
      if (cacheResults) {
        logCacheHit(
          ENTITY.DOCTOR,
          this.getSpecializationLinksByLocationOfCountry.name
        );
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(
          ENTITY.DOCTOR,
          this.getSpecializationLinksByLocationOfCountry.name
        );
        const specializations = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select(["specialization.name AS name", "slug.slug AS slug"])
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
          .innerJoin(State, "state", "state.country_id = :countryId", {
            countryId,
          })
          .andWhere("specOwner.specialization_id IN (:...specIds)", { specIds })
          .groupBy("specialization.name")
          .having("COUNT(DISTINCT doctor.id) > 200")
          .limit(10)
          .getRawMany();
        await redisClient.set(
          `${REDIS_KEYS.SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${countryId}:${ASSISTED_KEYS.SPECIALIZATION_IDS}#${specIds}`,
          JSON.stringify(specializations),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );

        return specializations;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorListing(
    customPage: Page,
    { specializationOrService, countryOrCity, area, pageType },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const QueryBuilder = getQueryManager().createQueryBuilder(
        Doctor,
        "doctor"
      );
      let doctors = QueryBuilder.select(["doctor.id AS id"]).where(
        "doctor.status_id = 1"
      );
      let firstLevelAreaIds: number[] = [];

      switch (true) {
        case [DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf()].includes(
          pageType
        ):
          const cityIds = await this.locationRepo.getCityIdsByCountryId(
            countryOrCity
          );
          doctors
            .innerJoin(
              SpecializationOwner,
              "specializationOwner",
              "doctor.id = specializationOwner.specialization_owners_id AND specializationOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Specialization,
              "specialization",
              "specialization.id = specializationOwner.specialization_id AND specialization.id = :spec",
              { spec: specializationOrService.sluggable_id }
            )
            .andWhere("doctor.city_id IN (:...cityIds)", {
              cityIds,
            });
          break;
        case [DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf()].includes(
          pageType
        ):
          doctors
            .innerJoin(
              SpecializationOwner,
              "specializationOwner",
              "doctor.id = specializationOwner.specialization_owners_id AND specializationOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Specialization,
              "specialization",
              "specialization.id = specializationOwner.specialization_id AND specialization.id = :spec",
              { spec: specializationOrService.sluggable_id }
            )
            .andWhere("doctor.city_id = :cityId", { cityId: countryOrCity });
          break;
        case [DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf()].includes(
          pageType
        ):
          firstLevelAreaIds = await this.areaRepo.nearByAreaIds(
            area.sluggable_id
          );

          doctors
            .innerJoin(
              SpecializationOwner,
              "specializationOwner",
              "doctor.id = specializationOwner.specialization_owners_id AND specializationOwner.specialization_owners_type = 'Doctor'"
            )
            .innerJoin(
              Specialization,
              "specialization",
              "specialization.id = specializationOwner.specialization_id AND specialization.id = :spec",
              { spec: specializationOrService.sluggable_id }
            )
            .leftJoin("doctor.doctor_visits", "docVisits")
            .leftJoin("docVisits.facility", "docFacility");

          if (firstLevelAreaIds.length > 0) {
            let areaIds: number[] = [...firstLevelAreaIds];
            for (let i = 0; i < firstLevelAreaIds.length; i++) {
              let secondLevelAreaIds = await this.areaRepo.nearByAreaIds(
                firstLevelAreaIds[i]
              );
              areaIds = [...areaIds, ...secondLevelAreaIds];
            }

            doctors.andWhere("docFacility.area_id IN (:...areaIds)", {
              areaIds,
            });
          } else {
            doctors.andWhere("doctor.city_id = :cityId", {
              cityId: countryOrCity,
            });
          }

          break;
        case [DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf()].includes(pageType):
          {
            const cityIds = await this.locationRepo.getCityIdsByCountryId(
              countryOrCity
            );
            doctors
              .innerJoin(
                ServiceProvider,
                "serviceProvider",
                "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
              )
              .innerJoin(
                Service,
                "service",
                "service.id = serviceProvider.service_id AND service.id = :service",
                { service: specializationOrService.sluggable_id }
              )
              .andWhere("doctor.city_id IN (:...cityIds)", {
                cityIds,
              });
          }
          break;
        case [DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf()].includes(pageType):
          {
            doctors
              .innerJoin(
                ServiceProvider,
                "serviceProvider",
                "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
              )
              .innerJoin(
                Service,
                "service",
                "service.id = serviceProvider.service_id AND service.id = :service",
                { service: specializationOrService.sluggable_id }
              )
              .andWhere("doctor.city_id = :city", { city: countryOrCity });
          }
          break;
        case [DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf()].includes(pageType):
          {
            firstLevelAreaIds = await this.areaRepo.nearByAreaIds(
              area.sluggable_id
            );
            doctors
              .innerJoin(
                ServiceProvider,
                "serviceProvider",
                "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
              )
              .innerJoin(
                Service,
                "service",
                "service.id = serviceProvider.service_id AND service.id = :service",
                { service: specializationOrService.sluggable_id }
              )
              .leftJoin("doctor.doctor_visits", "docVisits")
              .leftJoin("docVisits.facility", "docFacility");
            if (firstLevelAreaIds.length > 0) {
              let areaIds: number[] = [...firstLevelAreaIds];
              for (let i = 0; i < firstLevelAreaIds.length; i++) {
                let secondLevelAreaIds = await this.areaRepo.nearByAreaIds(
                  firstLevelAreaIds[i]
                );
                areaIds = [...areaIds, ...secondLevelAreaIds];
              }

              doctors.andWhere("docFacility.area_id IN (:...areaIds)", {
                areaIds,
              });
            } else {
              doctors.andWhere("doctor.city_id = :cityId", {
                cityId: countryOrCity,
              });
            }
          }
          break;
        default:
          break;
      }

      /** Fetching if there are custom doctor listing provided in Custom Page */
      let orderedDoctorIds: number[] = [];

      const OrderedDoctors = customPage?.meta_data?.ordered_doctors;

      if (OrderedDoctors?.length > 0) {
        orderedDoctorIds = _.map(OrderedDoctors, "id").reverse();
        doctors = doctors
          .orderBy(`field(doctor.id, ${orderedDoctorIds})`, "DESC")
          .orWhere("doctor.id IN (:...orderedDoctorIds)", {
            orderedDoctorIds,
          });
      }

      const ResultedDoctors = await doctors
        .innerJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
        // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
        .innerJoin(Facility, "facility", "docVisit.facility_id = facility.id")
        .groupBy("doctor.id")
        .addOrderBy("doctor.start_year", "ASC")
        .getRawMany();

      const ResultedDoctorIds = _.map(ResultedDoctors, "id");

      let doctorsArr: any = [];
      if (ResultedDoctorIds.length > 0) {
        doctorsArr = getQueryManager()
          .createQueryBuilder(Doctor, "doctor")
          .select([
            "doctor.id AS id",
            "doctor.title_name AS title_name",
            "doctor.first_name AS first_name",
            "doctor.middle_name AS middle_name",
            "doctor.last_name AS last_name",
            "doctor.gender AS gender",
            "doctor.email AS email",
            "docPhone.phone AS phone",
            "doctor.website AS website",
            "doctor.bio AS bio",
            "doctor.autogenerated_bio AS autogenerated_bio",
            "doctor.promotion AS promotion",
            "doctor.city_id AS city_id",
            "doctor.start_year AS start_year",
            "media.name AS media",
            "docSlug.slug AS doctorSlug",
            "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'status_id', facility.status_id, 'name', facility.name, 'type', facility.type, 'slug', facilitySlug.slug, 'area_id', facility.area_id, 'city_id', facility.city_id, 'latitude', facility.latitude, 'longitude', facility.longitude, 'fee', docVisit.fee, 'on_call', docVisit.on_call, 'visiting_hours', docVisit.visiting_hours, 'city_name', city.name)) AS facilities",
            "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
            "JSON_ARRAYAGG(docEducation.course) AS educationsArr",
            "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
          ])
          .leftJoin(DoctorPhone, "docPhone", "doctor.id = docPhone.doctor_id")
          .leftJoin(
            Media,
            "media",
            "media.entity_id = doctor.id AND media.entity_type = :type",
            { type: REVIEW_ENTITY_TYPE.DOCTOR }
          )
          .innerJoin(
            "doctor.slug",
            "docSlug",
            "docSlug.sluggable_type = 'Doctor'"
          )
          .innerJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
          // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
          .innerJoin(Facility, "facility", "docVisit.facility_id = facility.id")
          .leftJoin(
            "facility.slug",
            "facilitySlug",
            "facilitySlug.sluggable_type = 'Facility'"
          )
          .leftJoin(City, "city", "city.id = facility.city_id")
          .leftJoin("doctor.doctor_education", "docEducation")
          .leftJoin("doctor.doctor_experience", "doctorExperience")
          .where("doctor.id IN (:...ResultedDoctorIds)", {
            ResultedDoctorIds,
          })
          .andWhere("doctor.status_id = 1");

        if (orderedDoctorIds.length > 0) {
          doctorsArr = doctorsArr.orderBy(
            `field(doctor.id, ${ResultedDoctorIds})`
          );
        } else {
          if (
            [
              DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
            ].includes(pageType) &&
            firstLevelAreaIds.length > 0
          )
            doctorsArr = doctorsArr.orderBy(
              `field(facility.area_id, ${firstLevelAreaIds}) DESC, doctor.start_year`
            );
          else doctorsArr = doctorsArr.orderBy("doctor.start_year", "ASC");
        }

        doctorsArr = await doctorsArr
          .groupBy("doctor.id")
          .offset(pageOptionsDto?.skip)
          .limit(pageOptionsDto?.perPage)
          .execute();

        doctorsArr = doctorsArr.map((doctor: Doctor) => {
          return {
            ...doctor,
            // attaching the meta info from Custom Page if having for this doctor
            custom_page_meta: _.find(OrderedDoctors, (meta) => {
              if (doctor.id === meta?.id) return true;
            }),
          };
        });
      }

      const total = await QueryBuilder.getCount();

      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      return new PageDto(doctorsArr, pageMetaDto);
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getListingFaqs(specializationOrService: Slug) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}:${specializationOrService.sluggable_type}#${specializationOrService.sluggable_id}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getListingFaqs.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getListingFaqs.name);
        let faqs;
        if (specializationOrService.sluggable_type === "Specialization") {
          faqs = await getQueryManager()
            .createQueryBuilder(Tag, "tag")
            .select(["faq.id AS id"])
            .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
            .innerJoin(
              Faq,
              "faq",
              "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
            )
            .where(
              "tag.owner_id = :specId AND tag.owner_type = 'Specialization'",
              {
                specId: specializationOrService.sluggable_id,
              }
            )
            .andWhere("faq.status_id = 1")
            .orderBy("faq.updated_at", "DESC")
            .getRawMany();
        } else {
          faqs = await getQueryManager()
            .createQueryBuilder(Tag, "tag")
            .select(["faq.question AS question", "faq.answer AS answer"])
            .innerJoin(Taggable, "taggable", "taggable.tag_id = tag.id")
            .innerJoin(
              Faq,
              "faq",
              "faq.id = taggable.taggable_id AND taggable.taggable_type = 'Faq'"
            )
            .where("tag.owner_id = :serviceId AND tag.owner_type = 'Service'", {
              serviceId: specializationOrService.sluggable_id,
            })
            .andWhere("faq.status_id = 1")
            .orderBy("faq.updated_at", "DESC")
            .limit(8)
            .getRawMany();
        }
        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}:${specializationOrService.sluggable_type}#${specializationOrService.sluggable_id}`,
          JSON.stringify(faqs),
          {
            EX: EXPIRY.SEVEN_DAYS, //7 days
          }
        );
        return faqs;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  customSort(area: number, match: number): number {
    if (area === match) {
      return 0;
    } else {
      return 1;
    }
  }

  async addReview(doctorId: number, body: Review) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(Review)
        .values({
          entity_id: doctorId,
          entity_type: REVIEW_ENTITY_TYPE.DOCTOR,
          review: body.review,
          full_name: body.full_name,
          anonymity: body.anonymity,
          service_id: body.service_id,
          rating: body?.rating,
        })
        .execute();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorBySlug(doctorSlug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_SLUG}:${doctorSlug}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorBySlug.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorBySlug.name);
        let doctor: any = await getQueryManager()
          .createQueryBuilder(Doctor, "doctor")
          .select([
            "doctor.id AS id",
            "doctor.title_name AS title_name",
            "doctor.first_name AS first_name",
            "doctor.middle_name AS middle_name",
            "doctor.last_name AS last_name",
            "doctor.gender AS gender",
            "doctor.bio AS bio",
            "doctor.info AS info",
            "doctor.autogenerated_bio AS autogenerated_bio",
            "doctor.phone AS phone",
            "doctor.city_id AS city_id",
            "doctor.website AS website",
            "doctor.bio AS bio",
            "doctor.promotion AS promotion",
            "doctor.start_year AS start_year",
            "city.name AS city_name",
            "media.name AS media",
            "citySlug.slug AS city_slug",
            "JSON_ARRAYAGG(facilitySlug.slug) AS facilitySlug",
            "JSON_ARRAYAGG(docEmail.email) AS emails",
            "JSON_ARRAYAGG(docPhone.phone) AS phones",
            "JSON_ARRAYAGG(doctorMembership.name)as memberships",
            "JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year))as awards",
            "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
            // "JSON_ARRAYAGG(JSON_OBJECT('paper_name', citation.paper_name, 'paper_link', citation.paper_link, 'published_year', citation.published_year))as citations",
            "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
            "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
          ])
          .innerJoin("doctor.slug", "slug")
          .leftJoin(
            Media,
            "media",
            "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
          )
          .leftJoin("doctor.doctor_email", "docEmail")
          .leftJoin("doctor.doctor_education", "docEducation")
          .leftJoin("doctor.doctor_experience", "doctorExperience")
          .leftJoin("doctor.doctor_membership", "doctorMembership")
          .leftJoin("doctor.doctor_award", "docAward")
          .leftJoin("doctor.doctor_registration", "docRegistration")
          .leftJoin("doctor.doctor_phone", "docPhone")
          // .leftJoin(
          //   DoctorCitation,
          //   "docCitation",
          //   "docCitation.doctor_id = doctor.id"
          // )
          // .leftJoin(Citation, "citation", "docCitation.citation_id = citation.id")
          .leftJoin("doctor.city", "city")
          .leftJoin("city.slug", "citySlug", "citySlug.sluggable_type = 'City'")
          .leftJoin("doctor.doctor_visits", "docVisits")
          .leftJoin("docVisits.facility", "facility")
          .leftJoin(
            "facility.slug",
            "facilitySlug",
            "facilitySlug.sluggable_type = 'Facility'"
          )
          .where("slug.sluggable_type = 'Doctor' AND slug.slug = :doctorSlug", {
            doctorSlug,
          })
          .andWhere("doctor.status_id = 1")
          .getRawOne();

        await redisClient.set(
          `${REDIS_KEYS.DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_SLUG}:${doctorSlug}`,
          JSON.stringify(doctor),
          {
            EX: EXPIRY.TWO_DAYS, // 2 days
          }
        );
        return doctor;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorSpecializations(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorSpecializations.name);
        return JSON.parse(cacheResults);
      }
      logCacheMiss(ENTITY.DOCTOR, this.getDoctorSpecializations.name);
      let specializations: {
        id: number;
        name: string;
        common_name: string;
        adjective: string;
        description: string;
        slug: string;
      }[] = await getQueryManager()
        .createQueryBuilder(SpecializationOwner, "specOwner")
        .select([
          // "specOwner.id",
          "spec.id AS id",
          "spec.name AS name",
          "spec.common_name AS common_name",
          "spec.adjective AS adjective",
          "spec.description AS description",
          "slug.slug AS slug",
        ])
        .leftJoin(
          Specialization,
          "spec",
          "spec.id = specOwner.specialization_id"
        )
        .where(
          "specOwner.specialization_owners_id = :doctorId AND specOwner.specialization_owners_type = 'Doctor'",
          { doctorId }
        )
        .leftJoin("spec.slug", "slug", "slug.sluggable_type = 'Specialization'")
        .getRawMany();
      await redisClient.set(
        `${REDIS_KEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
        JSON.stringify(specializations),
        {
          EX: EXPIRY.THREE_DAYS, // 3 days
        }
      );
      return specializations;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorServices(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_SERVICES}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorServices.name);
        return JSON.parse(cacheResults);
      }
      logCacheMiss(ENTITY.DOCTOR, this.getDoctorServices.name);
      let services: {
        id: number;
        name: string;
        description: string;
      }[] = await getQueryManager()
        .createQueryBuilder(ServiceProvider, "serProvider")
        .select([
          "service.id AS id",
          "service.name AS name",
          "service.description AS description",
        ])
        .leftJoin(Service, "service", "service.id = serProvider.service_id")
        .where(
          "serProvider.service_providers_id = :doctorId AND serProvider.service_providers_type = 'Doctor'",
          { doctorId }
        )
        .getRawMany();
      await redisClient.set(
        `${REDIS_KEYS.DOCTOR_SERVICES}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
        JSON.stringify(services),
        {
          EX: EXPIRY.THREE_DAYS, // 3 days
        }
      );
      return services;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorRatings(doctorId: number) {
    try {
      let ratings = await getQueryManager()
        .createQueryBuilder(Review, "review")
        .select([
          "ROUND(AVG(review.rating),1) AS average_rating",
          "COUNT(review.id) AS rating_count",
        ])
        .where("review.entity_id = :doctorId AND review.entity_type = :type", {
          doctorId,
          type: REVIEW_ENTITY_TYPE.DOCTOR,
        })
        .getRawOne();

      return ratings;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServicesBasedLinksOfCountry(
    countryOrCity: number,
    serviceIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryOrCity}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getServicesBasedLinksOfCountry.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getServicesBasedLinksOfCountry.name);
        if (serviceIds.length === 0) return [];
        let services = getQueryManager()
          .createQueryBuilder(Service, "service")
          .select(["service.name AS name", "slug.slug AS slug"])
          .innerJoin(
            ServiceProvider,
            "serviceProvider",
            "serviceProvider.service_id = service.id"
          )
          .innerJoin(
            Doctor,
            "doctor",
            "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = service.id AND slug.sluggable_type = 'service'"
          )
          .innerJoin(City, "city", "city.id = doctor.city_id")
          .innerJoin(State, "state", "state.id = city.state_id")
          .where("state.country_id = :countryOrCity", { countryOrCity })
          .andWhere("service.status_id = 1")
          .andWhere("service.has_country_page = 1")
          .andWhere("serviceProvider.service_id IN (:...serviceIds)", {
            serviceIds,
          })
          .groupBy("service.name");
        if (countryOrCity !== COUNTRY_ID.INDIA)
          services.having("COUNT(DISTINCT doctor.id) > 5");
        else {
          services.having("COUNT(DISTINCT doctor.id) > 100");
        }
        const servicesList = await services.limit(10).getRawMany();
        await redisClient.set(
          `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${countryOrCity}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`,
          JSON.stringify(servicesList),
          {
            EX: EXPIRY.FOURTEEN_DAYS,
          }
        );

        return servicesList;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getServicesOfCityByServiceIds(
    countryOrCity: number,
    serviceIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${countryOrCity}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getServicesOfCityByServiceIds.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getServicesOfCityByServiceIds.name);
        if (serviceIds.length > 0) {
          let services = getQueryManager()
            .createQueryBuilder(Service, "service")
            .select(["service.name AS name", "slug.slug AS slug"])
            .innerJoin(
              ServiceProvider,
              "serviceProvider",
              "serviceProvider.service_id = service.id"
            )
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = serviceProvider.service_providers_id AND serviceProvider.service_providers_type = 'Doctor'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'service'"
            )
            .innerJoin(City, "city", "city.id = doctor.city_id")
            .where("city.id = :countryOrCity", { countryOrCity })
            .andWhere("service.status_id = 1")
            .andWhere("service.has_city_page = 1")
            .andWhere("serviceProvider.service_id IN (:...serviceIds)", {
              serviceIds,
            })
            .groupBy("service.name");
          services.having("COUNT(DISTINCT doctor.id) > 5");

          const servicesList = await services.limit(10).getRawMany();

          await redisClient.set(
            `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.CITY_ID}#${countryOrCity}:${ASSISTED_KEYS.SERVICE_IDS}#${serviceIds}`,
            JSON.stringify(servicesList),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );
          return servicesList;
        }
        return [];
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorCitations(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_CITATION}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorCitations.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorCitations.name);
        const citations = await getQueryManager()
          .createQueryBuilder(DoctorCitation, "docCitation")
          .select([
            "citation.paper_name AS paper_name",
            "citation.paper_link AS paper_link",
            "citation.published_year AS published_year",
          ])
          .innerJoin(Citation, "citation")
          .where(
            "citation.id = docCitation.citation_id AND docCitation.doctor_id = :doctorId",
            { doctorId }
          )
          .getRawMany();

        await redisClient.set(
          `${REDIS_KEYS.DOCTOR_CITATION}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
          JSON.stringify(citations),
          {
            EX: EXPIRY.SEVEN_DAYS, //7 days
          }
        );
        return citations;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAnswersOfDoctor(doctorId: number, limit?: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_ANSWERS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}${
          limit ? `:${ASSISTED_KEYS.LIMIT}#${limit}` : ""
        }`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getAnswersOfDoctor.name);
        return JSON.parse(cacheResults);
      }
      logCacheMiss(ENTITY.DOCTOR, this.getAnswersOfDoctor.name);
      let answers: any = getQueryManager()
        .createQueryBuilder(Answer, "answer")
        .select([
          "answer.body AS answer",
          "question.body AS question",
          "quesSlug.slug AS slug",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "answer.updated_at AS updated_at",
        ])
        .innerJoin("answer.question", "question")
        .innerJoin(
          "question.slug",
          "quesSlug",
          "quesSlug.sluggable_type = 'Question'"
        )
        .where(
          "answer.author_id = :doctorId AND answer.author_type = 'Doctor' AND answer.status_id = 1 ",
          {
            doctorId: doctorId,
          }
        )
        .orderBy("answer.created_at", "DESC");
      if (limit) answers.limit(limit);
      answers = await answers.getRawMany();
      await redisClient.set(
        `${REDIS_KEYS.DOCTOR_ANSWERS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}${
          limit ? `:${ASSISTED_KEYS.LIMIT}#${limit}` : ""
        }`,
        JSON.stringify(answers),
        {
          EX: EXPIRY.TWO_DAYS, // 2 days
        }
      );

      return answers;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAreaDoctorIds(areaId: number, serviceId: number, doctorId: number) {
    try {
      const areaIds = await this.areaRepo.nearByAreaIds(areaId);

      let doctorIdsObj: {
        doctorId: number;
      }[] = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "doctor_visits")
        .select(["doctor.id AS doctorId"])
        .innerJoin(
          "doctor_visits.facility",
          "facility",
          "facility.area_id IN (:areaIds)",
          {
            areaIds,
          }
        )
        .innerJoin("doctor_visits.doctor", "doctor", "doctor.status_id = 1")
        .innerJoin(
          ServiceProvider,
          "sp",
          "sp.service_providers_id = doctor.id AND sp.service_providers_type = 'Doctor'"
        )
        .where("facility.deleted_at IS NULL")
        .andWhere("sp.service_id = :serviceId", {
          serviceId,
        })
        .groupBy("doctor.id")
        .orderBy("doctor.points", "DESC")
        .getRawMany<{
          doctorId: number;
        }>();
      let doctorIds: number[] = doctorIdsObj.map(
        (obj: { doctorId: number }) => {
          return obj.doctorId;
        }
      );
      const MyPosition = doctorIds.indexOf(doctorId) + 1;
      return { doctorIds, myPosition: MyPosition };
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getListingPages(doctorId: number) {
    try {
      let result = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .select(["area.name", "area.id", "service.name", "service.id"])
        .innerJoin(Facility, "facility", "facility.area_id = area.id")
        .innerJoin(
          DoctorVisit,
          "dv",
          "dv.facility_id = facility.id AND dv.doctor_id = :doctorId",
          { doctorId }
        )
        .innerJoin(
          ServiceProvider,
          "sp",
          "sp.service_providers_id = dv.doctor_id AND sp.service_providers_type = 'Doctor'"
        )
        .innerJoin(Service, "service", "service.id = sp.service_id")
        .getRawMany();
      result = result.map(async (page) => {
        const myrank = (
          await this.getAreaDoctorIds(page.area_id, page.service_id, doctorId)
        )?.myPosition;
        return { ...page, myrank };
      });
      return Promise.all(result);
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default DoctorRepository;
