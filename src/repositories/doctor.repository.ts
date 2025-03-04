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
  DoctorEmail,
  Slug,
  Answer,
  DoctorCitation,
  Citation,
  Blog,
  PatientStoryOwner,
  PatientStory,
  FacilityPhone,
  Faq,
} from "../entity";
import { container } from "../loaders/container";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { DOCTOR_LISTING_TYPE } from "../utils/listingType.util";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { REVIEW_ENTITY_TYPE } from "../utils/enums/facilityType.enum";
import { Review } from "../entity/review.entity";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { ENTITY } from "../utils/enums/entity.enum";
import {
  GetAreaEntity,
  GetBlogEntity,
  GetServiceEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import { sendRedisResponse } from "../utils/index.util";
import { getImageUrl } from "../services/image.service";
import redis from "../plugins/redis";
import { FilteringObj } from "../utils/type";
import { SelectQueryBuilder } from "typeorm";
import { attchFilteringObjToRedisKey } from "../utils/attachFilteringObjToRedisKey.util";
import { SORTING } from "../utils/enums/sorting.enum";
import { Actionables } from "../entity/actionables.entity";
import { DoctorWidgetKeys } from "../entity/doctorWidgetKeys";
import moment from "moment";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { ProfileEntities } from "../entity/profileEntities.entity";
import { DoctorProfileTranslation } from "../entity/doctorProfileTranslation";
import { NotFound } from "../exceptions";

class DoctorRepository {
  protected locationRepo = container.cradle.locationRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected utilityService = container.cradle.utilityService;
  protected topCityIdsIndia = [2707, 706, 1558, 3659, 4460, 2763, 783, 5583];
  protected topCityIdsTurkey = [40690, 40331, 40349, 40468, 40708];

  async getDoctorById(docId: number) {
    try {
      if (!docId) return {};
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

        // result.forEach((obj) => this.utilityService.parseJSONFields(obj));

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
      if (!doctorId) return {};
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_REVIEWS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorReviews.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorReviews.name);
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
            "review.entity_id = :doctorId AND review.entity_type = :type",
            { doctorId, type: REVIEW_ENTITY_TYPE.DOCTOR }
          )
          .andWhere("review.status_id = 1")
          .orderBy("review.created_at", "DESC")
          .getRawMany();

        // reviews.forEach((obj) => this.utilityService.parseJSONFields(obj));

        if (reviews && reviews.length > 0)
          await redisClient.set(
            `${REDIS_KEYS.DOCTOR_REVIEWS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
            JSON.stringify(reviews),
            {
              EX: EXPIRY.ONE_DAY,
            }
          );
        return reviews;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorListingWithFilter(
    customPage: Page | undefined,
    {
      specializationOrService,
      countryOrCity,
      area,
      pageType,
    }: {
      specializationOrService: Slug;
      countryOrCity: number;
      area: GetAreaEntity;
      pageType: string;
    },
    pageOptionsDto: PageOptionsDto,
    filteringObj: FilteringObj,
    isNew: number
  ) {
    try {
      let key: string = "";

      if (area?.id) {
        key = `${REDIS_KEYS.DOCTOR_LISTING}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService?.sluggable_type}#${specializationOrService?.slug}#${specializationOrService?.sluggable_id}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCity}:${ASSISTED_KEYS.AREA_ID}#${area.id}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;
      } else {
        key = `${REDIS_KEYS.DOCTOR_LISTING}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService?.sluggable_type}#${specializationOrService?.slug}#${specializationOrService?.sluggable_id}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCity}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;
      }
      key = attchFilteringObjToRedisKey(key, filteringObj);

      if (isNew === 1) {
        await redisClient.del(key);
      }
      const cacheResults = await redisClient.get(key);
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorListingWithFilter.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorListingWithFilter.name);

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
          ): {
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
          }
          case [DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf()].includes(
            pageType
          ): {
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
          }
          case [DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf()].includes(
            pageType
          ): {
            firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(area?.id);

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

            if (firstLevelAreaIds?.length > 0) {
              let areaIds: number[] = [...firstLevelAreaIds];
              for (let i = 0; i < firstLevelAreaIds.length; i++) {
                let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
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
          }
          case [DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf()].includes(
            pageType
          ):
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
              firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(
                area?.id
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
                  let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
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

        orderedDoctorIds = _.map(OrderedDoctors, "id").reverse();

        if (OrderedDoctors?.length > 0) {
          doctors = doctors.orderBy(
            `field(doctor.id, ${orderedDoctorIds})`,
            "DESC"
          );
          // if (pageOptionsDto?.page === 1)
          //   doctors = doctors.orWhere("doctor.id IN (:...orderedDoctorIds)", {
          //     orderedDoctorIds,
          //   });
        }

        doctors = this.attachFilter(filteringObj, doctors);

        const ResultedDoctors = await doctors
          .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
          // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
          .leftJoin(Facility, "facility", "docVisit.facility_id = facility.id")
          .groupBy("doctor.id")
          .addOrderBy("doctor.start_year", "ASC")
          .getRawMany();

        // ResultedDoctors.forEach((obj) =>
        //   this.utilityService.parseJSONFields(obj)
        // );

        let ResultedDoctorIds = _.map(ResultedDoctors, "id");
        ResultedDoctorIds = ResultedDoctorIds.filter((id) => id !== null);
        let doctorsArr: any = [];
        if (ResultedDoctorIds.length > 0) {
          doctorsArr = getQueryManager()
            .createQueryBuilder(Doctor, "doctor")
            .select([
              "doctor.id AS id",
              "1 AS filteredDoctor",
              "doctor.title_name AS title_name",
              "doctor.first_name AS first_name",
              "doctor.middle_name AS middle_name",
              "doctor.last_name AS last_name",
              "doctor.gender AS gender",
              "doctor.email AS email",
              "doctor.phone AS docPhone",
              "doctor.whatsapp_number AS whatsapp_number",
              "docPhone.phone AS phone",
              "doctor.website AS website",
              //"doctor.bio AS bio",
              "doctor.autogenerated_bio AS autogenerated_bio",
              "doctor.promotion AS promotion",
              "doctor.city_id AS city_id",
              "doctor.call_now_status AS call_now_status",
              "doctor.book_appointment_status AS book_appointment_status",
              "doctor.is_connected AS is_connected",
              "city.name AS city_name",
              "doctor.start_year AS start_year",
              "media.name AS media",
              "docSlug.slug AS doctorSlug",
              "doctor.verified_at AS verified_at",
              //"JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
              "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'status_id', facility.status_id, 'name', facility.name, 'type', facility.type, 'slug', facilitySlug.slug, 'area_id', facility.area_id, 'city_id', facility.city_id, 'latitude', facility.latitude, 'longitude', facility.longitude, 'fee', docVisit.fee, 'on_call', docVisit.on_call, 'visiting_hours', docVisit.visiting_hours, 'city_name', city.name, 'calling_number', fphone.phone, 'google_map_link',facility.google_map_link)) AS facilities",
              // "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
              // "JSON_ARRAYAGG(docEducation.course) AS educationsArr",
              // "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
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
            .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
            // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
            .leftJoin(
              Facility,
              "facility",
              "docVisit.facility_id = facility.id"
            )
            .leftJoin(
              FacilityPhone,
              "fphone",
              "fphone.facility_id = facility.id"
            )
            .leftJoin(
              "facility.slug",
              "facilitySlug",
              "facilitySlug.sluggable_type = 'Facility'"
            )
            .leftJoin(City, "city", "city.id = facility.city_id")
            // .leftJoin("doctor.doctor_education", "docEducation")
            // .leftJoin("doctor.doctor_experience", "doctorExperience")
            // .leftJoin("doctor.doctor_registration", "docRegistration")
            .where("doctor.id IN (:...ResultedDoctorIds)", {
              ResultedDoctorIds,
            })
            .andWhere("doctor.status_id = 1");

          doctorsArr = this.attachFilter(filteringObj, doctorsArr);
          if (orderedDoctorIds.length > 0) {
            doctorsArr = doctorsArr.orderBy(
              `field(doctor.id, ${ResultedDoctorIds})`
            );
          } else {
            if (
              [
                DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
                DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
              ].includes(pageType)
            )
              doctorsArr = doctorsArr.orderBy("doctor.points", "DESC");
            else doctorsArr = doctorsArr.orderBy("doctor.start_year", "ASC");
          }

          doctorsArr = doctorsArr;

          doctorsArr = await doctorsArr
            .groupBy("doctor.id")
            .offset(pageOptionsDto?.skip)
            .limit(pageOptionsDto?.perPage)
            .execute();

          doctorsArr.forEach((obj) => this.utilityService.parseJSONFields(obj));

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
        const doctorIds = doctorsArr?.map((doctor) => {
          return doctor.id;
        });
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        let result = new PageDto(doctorsArr, pageMetaDto);

        if (total < 10) {
          const unfilteredDoctors = await this.getDoctorListingWithoutFilter(
            customPage,
            { specializationOrService, countryOrCity, area, pageType },
            pageOptionsDto,
            0,
            doctorIds,
            total
          );
          result = {
            data: [...result.data, ...unfilteredDoctors.data],
            //@ts-ignore
            meta: this.fixMeta(result.meta, unfilteredDoctors.meta),
          };
        }

        await redisClient.set(key, JSON.stringify(result), {
          EX: EXPIRY.ONE_DAY,
        });

        return result;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  fixMeta(meta1: PageMetaDto, meta2: PageMetaDto) {
    try {
      return {
        page: Math.min(meta1.page, meta2.page),
        per_page: Math.max(meta1.per_page, meta2.per_page),
        total: meta1.total + meta2.total,
        page_count: meta1.page_count + meta2.page_count,
        has_previous_page: meta1.has_previous_page || meta2.has_previous_page,
        has_next_page: meta1.has_next_page || meta2.has_next_page,
      };
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorListingWithoutFilter(
    customPage: Page | undefined,
    {
      specializationOrService,
      countryOrCity,
      area,
      pageType,
    }: {
      specializationOrService: Slug;
      countryOrCity: number;
      area: GetAreaEntity;
      pageType: string;
    },
    pageOptionsDto: PageOptionsDto,
    isNew: number,
    doctorIds?: number[],
    total?: number
  ) {
    try {
      let key: string = "";
      let count = total || 0;
      if (area?.id) {
        key = `${REDIS_KEYS.DOCTOR_LISTING}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService?.sluggable_type}#${specializationOrService?.slug}#${specializationOrService?.sluggable_id}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCity}:${ASSISTED_KEYS.AREA_ID}#${area.id}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;
      } else {
        key = `${REDIS_KEYS.DOCTOR_LISTING}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService?.sluggable_type}#${specializationOrService?.slug}#${specializationOrService?.sluggable_id}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCity}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;
      }
      if (doctorIds && doctorIds.length > 0) {
        key += `:${ASSISTED_KEYS.DOCTOR_IDS}#${doctorIds}`;
      }
      if (isNew == 1) {
        await redisClient.del(key);
      }
      const cacheResults = await redisClient.get(key);
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorListingWithoutFilter.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorListingWithoutFilter.name);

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
          ): {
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
          }
          case [DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf()].includes(
            pageType
          ): {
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
          }
          case [DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf()].includes(
            pageType
          ): {
            firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(area?.id);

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

            if (firstLevelAreaIds?.length > 0) {
              let areaIds: number[] = [...firstLevelAreaIds];
              for (let i = 0; i < firstLevelAreaIds.length; i++) {
                let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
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
          }
          case [DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf()].includes(
            pageType
          ):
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
              firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(
                area?.id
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
              if (firstLevelAreaIds?.length > 0) {
                let areaIds: number[] = [...firstLevelAreaIds];
                for (let i = 0; i < firstLevelAreaIds.length; i++) {
                  let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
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

        orderedDoctorIds = _.map(OrderedDoctors, "id").reverse();

        if (OrderedDoctors?.length > 0) {
          doctors = doctors
            .orderBy(`field(doctor.id, ${orderedDoctorIds})`, "DESC")
            .orWhere("doctor.id IN (:...orderedDoctorIds)", {
              orderedDoctorIds,
            });
        }

        if (doctorIds && doctorIds?.length > 0) {
          doctors.andWhere("doctor.id NOT IN (:...doctorIds)", { doctorIds });
        }
        let ResultedDoctors: any = doctors
          .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
          // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
          .leftJoin(Facility, "facility", "docVisit.facility_id = facility.id")
          .groupBy("doctor.id");

        if (
          [
            DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
            DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          ].includes(pageType) &&
          area
        ) {
          firstLevelAreaIds = [...firstLevelAreaIds, area.id];
          ResultedDoctors = ResultedDoctors.addOrderBy(
            `field(facility.area_id, ${firstLevelAreaIds}) DESC, doctor.start_year`
          );
        } else {
          ResultedDoctors = ResultedDoctors.addOrderBy(
            "doctor.start_year",
            "ASC"
          );
        }

        ResultedDoctors = await ResultedDoctors.getRawMany();

        let ResultedDoctorIds = _.map(ResultedDoctors, "id");
        ResultedDoctorIds = ResultedDoctorIds.filter((id) => id !== null);
        ResultedDoctorIds = ResultedDoctorIds.slice(
          pageOptionsDto.skip,
          count
            ? pageOptionsDto.skip + pageOptionsDto?.perPage - count
            : pageOptionsDto.skip + pageOptionsDto?.perPage
        );
        let doctorsArr: any = [];
        if (ResultedDoctorIds.length > 0) {
          for (let i = 0; i < ResultedDoctorIds.length; i++) {
            const redisKey = `${REDIS_KEYS.DOCTOR_LISTING}:${ASSISTED_KEYS.DOCTOR_ID}#${ResultedDoctorIds[i]}}`;
            if (isNew == 1) {
              await redisClient.del(redisKey);
            }
            const cacheResults = await redis.get(redisKey);
            let doctor;

            if (cacheResults) {
              logCacheHit(ENTITY.DOCTOR, "doctorListingDoctorId");

              doctor = sendRedisResponse(cacheResults);
            } else {
              logCacheMiss(ENTITY.DOCTOR, "doctorListingDoctorId");
              doctor = await getQueryManager()
                .createQueryBuilder(Doctor, "doctor")
                .select([
                  "doctor.id AS id",
                  "0 AS filteredDoctor",
                  "doctor.title_name AS title_name",
                  "doctor.first_name AS first_name",
                  "doctor.middle_name AS middle_name",
                  "doctor.last_name AS last_name",
                  "doctor.gender AS gender",
                  "doctor.email AS email",
                  "doctor.phone AS docPhone",
                  "doctor.whatsapp_number AS whatsapp_number",
                  "docPhone.phone AS phone",
                  "doctor.website AS website",
                  //"doctor.bio AS bio",
                  "doctor.autogenerated_bio AS autogenerated_bio",
                  "doctor.promotion AS promotion",
                  "doctor.city_id AS city_id",
                  "doctor.call_now_status AS call_now_status",
                  "doctor.book_appointment_status AS book_appointment_status",
                  "doctor.is_connected AS is_connected",
                  "city.name AS city_name",
                  "doctor.start_year AS start_year",
                  "media.name AS media",
                  "docSlug.slug AS doctorSlug",
                  "doctor.verified_at AS verified_at",
                  //"JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
                  "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'status_id', facility.status_id, 'name', facility.name, 'type', facility.type, 'slug', facilitySlug.slug, 'area_id', facility.area_id, 'city_id', facility.city_id, 'latitude', facility.latitude, 'longitude', facility.longitude, 'fee', docVisit.fee, 'on_call', docVisit.on_call, 'visiting_hours', docVisit.visiting_hours, 'city_name', city.name, 'calling_number', fphone.phone , 'google_map_link',facility.google_map_link)) AS facilities",
                  //"JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
                  // "JSON_ARRAYAGG(docEducation.course) AS educationsArr",
                  // "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
                ])
                .leftJoin(
                  DoctorPhone,
                  "docPhone",
                  "doctor.id = docPhone.doctor_id"
                )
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
                .leftJoin(
                  DoctorVisit,
                  "docVisit",
                  "docVisit.doctor_id = doctor.id"
                )
                // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
                .leftJoin(
                  Facility,
                  "facility",
                  "docVisit.facility_id = facility.id"
                )
                .leftJoin(
                  FacilityPhone,
                  "fphone",
                  "fphone.facility_id = facility.id"
                )
                .leftJoin(
                  "facility.slug",
                  "facilitySlug",
                  "facilitySlug.sluggable_type = 'Facility'"
                )
                .leftJoin(City, "city", "city.id = facility.city_id")
                //.leftJoin("doctor.doctor_education", "docEducation")
                //.leftJoin("doctor.doctor_experience", "doctorExperience")
                //.leftJoin("doctor.doctor_registration", "docRegistration")
                .where("doctor.id = :doctorId", {
                  doctorId: ResultedDoctorIds[i],
                })
                .andWhere("doctor.status_id = 1")
                .getRawOne();

              await redis.set(redisKey, JSON.stringify(doctor), {
                EX: EXPIRY.SEVEN_DAYS,
              });
            }
            doctorsArr.push(doctor);
          }
          if (orderedDoctorIds.length > 0) {
            doctorsArr = doctorsArr.sort(
              (a, b) =>
                orderedDoctorIds.indexOf(b.id) - orderedDoctorIds.indexOf(a.id)
            );
          }
          // else {
          // if (
          //   [
          //     DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          //     DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          //   ].includes(pageType)
          // ) {
          //   doctorsArr = doctorsArr.sort(
          //     (a, b) => b.doctor?.points - a.doctor?.points
          //   );
          // } else {
          //   doctorsArr = doctorsArr.sort(
          //     (a, b) => a.doctor?.start_year - b.doctor?.start_year
          //   );
          // }
          // }

          doctorsArr.forEach((obj) => this.utilityService.parseJSONFields(obj));
          doctorsArr = doctorsArr
            .filter((doctor: Doctor) => doctor.id !== null)
            .map((doctor: Doctor) => {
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
        const result = new PageDto(doctorsArr, pageMetaDto);

        await redisClient.set(key, JSON.stringify(result), {
          EX: isNew || !customPage ? EXPIRY.FOURTEEN_DAYS : EXPIRY.ONE_DAY,
        });

        return result;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAllDoctorListing(
    customPage: Page | undefined,
    {
      specializationOrService,
      countryOrCity,
      area,
      pageType,
    }: {
      specializationOrService: Slug;
      countryOrCity: number;
      area: GetAreaEntity;
      pageType: string;
    },
    pageOptionsDto: PageOptionsDto,
    docCount: any,
    doctorIds?: number[]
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
        ): {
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
        }
        case [DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf()].includes(
          pageType
        ): {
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
        }
        case [DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf()].includes(
          pageType
        ): {
          firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(area?.id);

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

          if (firstLevelAreaIds?.length > 0) {
            let areaIds: number[] = [...firstLevelAreaIds];
            for (let i = 0; i < firstLevelAreaIds.length; i++) {
              let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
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
        }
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
            firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(area?.id);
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
            if (firstLevelAreaIds?.length > 0) {
              let areaIds: number[] = [...firstLevelAreaIds];
              for (let i = 0; i < firstLevelAreaIds.length; i++) {
                let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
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

      orderedDoctorIds = _.map(OrderedDoctors, "id").reverse();

      if (OrderedDoctors?.length > 0) {
        doctors = doctors
          .orderBy(`field(doctor.id, ${orderedDoctorIds})`, "DESC")
          .orWhere("doctor.id IN (:...orderedDoctorIds)", {
            orderedDoctorIds,
          });
      }

      if (doctorIds && doctorIds?.length > 0) {
        doctors.andWhere("doctor.id NOT IN (:...doctorIds)", { doctorIds });
      }
      let ResultedDoctors = await doctors
        .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
        // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
        .leftJoin(Facility, "facility", "docVisit.facility_id = facility.id")
        .groupBy("doctor.id")
        .addOrderBy("doctor.start_year", "ASC")
        .getRawMany();

      let ResultedDoctorIds = _.map(ResultedDoctors, "id");
      if (!docCount) {
        ResultedDoctorIds = ResultedDoctorIds.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto?.perPage
        );
      } else {
        ResultedDoctorIds = ResultedDoctorIds.slice(0, 50);
      }
      let doctorsArr: any = [];
      if (ResultedDoctorIds.length > 0) {
        for (let i = 0; i < ResultedDoctorIds.length; i++) {
          let doctor = await getQueryManager()
            .createQueryBuilder(Doctor, "doctor")
            .select([
              "doctor.id AS id",
              "0 AS filteredDoctor",
              "doctor.title_name AS title_name",
              "doctor.first_name AS first_name",
              "doctor.middle_name AS middle_name",
              "doctor.last_name AS last_name",
              "doctor.gender AS gender",
              "doctor.email AS email",
              "doctor.phone AS docPhone",
              "doctor.whatsapp_number AS whatsapp_number",
              "docPhone.phone AS phone",
              "doctor.website AS website",
              "doctor.bio AS bio",
              "doctor.autogenerated_bio AS autogenerated_bio",
              "doctor.promotion AS promotion",
              "doctor.city_id AS city_id",
              "city.name AS city_name",
              "doctor.start_year AS start_year",
              "media.name AS media",
              "docSlug.slug AS doctorSlug",
              "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'status_id', facility.status_id, 'name', facility.name, 'type', facility.type, 'slug', facilitySlug.slug, 'area_id', facility.area_id, 'city_id', facility.city_id, 'latitude', facility.latitude, 'longitude', facility.longitude, 'fee', docVisit.fee, 'on_call', docVisit.on_call, 'visiting_hours', docVisit.visiting_hours, 'city_name', city.name)) AS facilities",
              "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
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
            .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
            // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
            .leftJoin(
              Facility,
              "facility",
              "docVisit.facility_id = facility.id"
            )
            .leftJoin(
              "facility.slug",
              "facilitySlug",
              "facilitySlug.sluggable_type = 'Facility'"
            )
            .leftJoin(City, "city", "city.id = facility.city_id")
            .leftJoin("doctor.doctor_education", "docEducation")
            .leftJoin("doctor.doctor_experience", "doctorExperience")
            .leftJoin("doctor.doctor_registration", "docRegistration")
            .where("doctor.id = :doctorId", {
              doctorId: ResultedDoctorIds[i],
            })
            .andWhere("doctor.status_id = 1")
            .getRawOne();
          doctorsArr.push(doctor);
        }
        if (orderedDoctorIds.length > 0) {
          doctorsArr = doctorsArr.sort(
            (a, b) =>
              orderedDoctorIds.indexOf(b.id) - orderedDoctorIds.indexOf(a.id)
          );
        } else {
          if (
            [
              DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
            ].includes(pageType)
          ) {
            doctorsArr = doctorsArr.sort(
              (a, b) => b.doctor.points - a.doctor.points
            );
          } else {
            doctorsArr = doctorsArr.sort(
              (a, b) => a.doctor?.start_year - b.doctor?.start_year
            );
          }
        }

        doctorsArr.forEach((obj) => this.utilityService.parseJSONFields(obj));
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
      const result = new PageDto(doctorsArr, pageMetaDto);

      return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getBlogsReviewedByDoctor(
    doctorId: number,
    blog_limit: number | undefined
  ) {
    try {
      let result: GetBlogEntity[] = [];

      if (doctorId) {
        const redisKey = `${REDIS_KEYS.DOCTOR_REVIEWED_BLOGS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`;
        const cacheResults = await redis.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.CATEGORY, this.getBlogsReviewedByDoctor.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.CATEGORY, this.getBlogsReviewedByDoctor.name);

          let blogPages: any = await getQueryManager()
            .createQueryBuilder(Blog, "blog")
            .select([
              "blog.id AS id",
              "blog.title AS title",
              "blog.description AS description",
              "page.url AS url",
              "media.name AS media_name",
            ])
            .innerJoin(Page, "page", "page.id = blog.page_id")
            .leftJoin(
              Media,
              "media",
              "media.entity_id = blog.id AND media.entity_type = 'Blog' AND media.purpose = 'blog_banner'"
            )
            .where("page.is_active = 1")
            .andWhere("blog.status_id = 1")
            .andWhere("blog.reviewed_by = :doctorId", { doctorId })
            .groupBy("blog.id");

          if (blog_limit) {
            blogPages = await blogPages.limit(blog_limit).getRawMany();
          } else {
            blogPages = await blogPages.getRawMany();
          }

          // blogPages.forEach((obj) => this.utilityService.parseJSONFields(obj));

          blogPages.forEach((blog) => {
            result.push({
              id: blog.id,
              title: blog.title,
              description: blog.description,
              url: blog.url,
              banner: {
                url: blog?.media_name ? getImageUrl(blog.media_name) : null,
                alt_text: "Blog Banner Image",
              },
            });
          });

          await redis.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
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

  async addReview(doctorId: number | undefined, body: Review) {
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
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorBySlug(doctorSlug: string) {
    try {
      if (!doctorSlug) throw new Error("Doctor Slug not provided");
      const redisKey = `${REDIS_KEYS.DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_SLUG}:${doctorSlug}`;
      const cacheResults = await redisClient.get(redisKey);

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
            "doctor.whatsapp_number AS whatsapp_number",
            "doctor.city_id AS city_id",
            "doctor.website AS website",
            "doctor.bio AS bio",
            "doctor.promotion AS promotion",
            "doctor.start_year AS start_year",
            "doctor.call_now_status AS call_now_status",
            "doctor.book_appointment_status AS book_appointment_status",
            "doctor.video_appointment_status AS video_appointment_status",
            "city.name AS city_name",
            "media.name AS media",
            "citySlug.slug AS city_slug",
            "JSON_ARRAYAGG(facilitySlug.slug) AS facilitySlug",
            "JSON_ARRAYAGG(docEmail.email) AS emails",
            "JSON_ARRAYAGG(docPhone.phone) AS phones",
            "JSON_ARRAYAGG(doctorMembership.name)as memberships",
            "JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year))as awards",
            "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
            "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
            "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
            "JSON_ARRAYAGG(JSON_OBJECT('title',`pstory`.`title`,'description', `pstory`.`description`,'url',`page`.`url`)) AS patient_stories",
            "doctor.youtube_profile_link AS youtube_profile_link",
            "doctor.youtube_link AS youtube_link",
            "doctor.gmb_review_url AS gmb_review_url",
            "doctor.gmb_profile_url AS gmb_profile_url",
          ])
          .innerJoin("doctor.slug", "slug")
          .leftJoin(
            Media,
            "media",
            "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
          )
          .leftJoin(
            PatientStoryOwner,
            "pStoryOwner",
            "pStoryOwner.patient_story_owner_type='Doctor' AND pStoryOwner.patient_story_owner_id=doctor.id"
          )
          .leftJoin(
            PatientStory,
            "pstory",
            "pstory.id = pStoryOwner.patient_story_id"
          )
          .leftJoin(Page, "page", "page.id=pstory.page_id")

          .leftJoin("doctor.doctor_email", "docEmail")
          .leftJoin("doctor.doctor_education", "docEducation")
          .leftJoin("doctor.doctor_experience", "doctorExperience")
          .leftJoin("doctor.doctor_membership", "doctorMembership")
          .leftJoin("doctor.doctor_award", "docAward")
          .leftJoin("doctor.doctor_registration", "docRegistration")
          .leftJoin("doctor.doctor_phone", "docPhone")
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

        this.utilityService.parseJSONFields(doctor);

        await redisClient.set(redisKey, JSON.stringify(doctor), {
          EX: EXPIRY.TWO_DAYS,
        });

        return doctor;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  public async getCustomDoctorDetailsById(doctorId: number) {
    try {
        if (!doctorId) throw new Error("Doctor ID not provided");

        const doctorRaw = await getQueryManager()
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
              "doctor.whatsapp_number AS whatsapp_number",
              "doctor.city_id AS city_id",
              "doctor.website AS website",
              "doctor.promotion AS promotion",
              "doctor.start_year AS start_year",
              "doctor.call_now_status AS call_now_status",
              "doctor.book_appointment_status AS book_appointment_status",
              "doctor.video_appointment_status AS video_appointment_status",
              "doctor.is_connected AS is_connected",
              "doctor.youtube_profile_link AS youtube_profile_link",
              "doctor.youtube_link AS youtube_link",
              "doctor.gmb_review_url AS gmb_review_url",
              "doctor.gmb_profile_url AS gmb_profile_url",
    
              // City
              "city.name AS city_name",
              "citySlug.slug AS city_slug",
    
              // Doctor slug (if needed)
              "slug.slug AS slug",
    
              // Media
              "media.name AS media",
    
              // Facility slugs
              "JSON_ARRAYAGG(facilitySlug.slug) AS facilitySlug",
    
              // Email, phone, memberships, awards, etc.
              "JSON_ARRAYAGG(docEmail.email) AS emails",
              "JSON_ARRAYAGG(docPhone.phone) AS phones",
              "JSON_ARRAYAGG(doctorMembership.name) AS memberships",
    
              // Awards
              "JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year)) AS awards",
    
              // Registrations
              "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number)) AS registrations",
    
              // Experience
              "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
    
              // Education
              "JSON_ARRAYAGG(JSON_OBJECT('field_of_study', docEducation.field_of_study, 'course', docEducation.course, 'college', docEducation.college, 'graduation_year', docEducation.graduation_year)) AS educations",
            ])
            // Slug join
        .innerJoin("doctor.slug", "slug", "slug.sluggable_type = 'Doctor'")
        // city join
        .leftJoin("doctor.city", "city")
        .leftJoin("city.slug", "citySlug", "citySlug.sluggable_type = 'City'")
        // media join
        .leftJoin(
          Media,
          "media",
          "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
        )
       
        .leftJoin("doctor.doctor_email", "docEmail")
        .leftJoin("doctor.doctor_phone", "docPhone")
        .leftJoin("doctor.doctor_membership", "doctorMembership")
        .leftJoin("doctor.doctor_award", "docAward")
        .leftJoin("doctor.doctor_registration", "docRegistration")
        .leftJoin("doctor.doctor_education", "docEducation")
        .leftJoin("doctor.doctor_experience", "doctorExperience")
        // Facility visits
        .leftJoin("doctor.doctor_visits", "docVisits")
        .leftJoin("docVisits.facility", "facility")
        .leftJoin(
          "facility.slug",
          "facilitySlug",
          "facilitySlug.sluggable_type = 'Facility'"
        )

        .where("doctor.id = :doctorId", { doctorId })
        // If you only want "published" doctors:
        // .andWhere("doctor.status_id = 1")
        .groupBy("doctor.id")
        .getRawOne();

        if (!doctorRaw || !doctorRaw.id) {
            throw new NotFound({ message: "Doctor not found or unpublished" });
        }

          // 4. Parse JSON fields
      doctorRaw.emails = JSON.parse(doctorRaw.emails || "[]");
      doctorRaw.phones = JSON.parse(doctorRaw.phones || "[]");
      doctorRaw.facilitySlug = JSON.parse(doctorRaw.facilitySlug || "[]");
      doctorRaw.memberships = JSON.parse(doctorRaw.memberships || "[]");
      doctorRaw.awards = JSON.parse(doctorRaw.awards || "[]");
      doctorRaw.registrations = JSON.parse(doctorRaw.registrations || "[]");
      doctorRaw.educations = JSON.parse(doctorRaw.educations || "[]");
      doctorRaw.experience = JSON.parse(doctorRaw.experience || "[]");

      const finalResult = {
        doctor: doctorRaw,
      };

      // await redisClient.set(redisKey, JSON.stringify(finalResult), {
      //   EX: EXPIRY.TWO_DAYS,
      // });

      return finalResult;
    } catch (error: any) {
      handleDbException(error);
    }
}


  async getDoctorSpecializations(
    doctorId: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (doctorId) {
        const redisKey = `${REDIS_KEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorSpecializations.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorSpecializations.name);

          let specializations: GetSpecEntity[] = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "specOwner")
            .select([
              "spec.id AS id",
              "spec.adjective AS name",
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
            .leftJoin(
              "spec.slug",
              "slug",
              "slug.sluggable_type = 'Specialization'"
            )
            .getRawMany();
          // specializations.forEach((obj) =>
          //   this.utilityService.parseJSONFields(obj)
          // );
          if (specializations.length > 0) result = specializations;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getDoctorServices(doctorId: number): Promise<GetServiceEntity[]> {
    try {
      let result: GetServiceEntity[] = [];
      if (doctorId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.DOCTOR_SERVICES}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorServices.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorServices.name);

          const services: GetServiceEntity[] = await getQueryManager()
            .createQueryBuilder(ServiceProvider, "serProvider")
            .select([
              "service.id AS id",
              "service.name AS name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Service,
              "service",
              "service.id = serProvider.service_id"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
            )
            .where(
              "serProvider.service_providers_id = :doctorId AND serProvider.service_providers_type = 'Doctor'",
              { doctorId }
            )
            .getRawMany();

          // services.forEach((obj) => this.utilityService.parseJSONFields(obj));

          if (services.length > 0) result = services;

          await redisClient.set(
            `${REDIS_KEYS.DOCTOR_SERVICES}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getDoctorRatings(doctorId: number) {
    try {
      if (!doctorId) return {};

      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_RATING}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorRatings.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorRatings.name);

        const ratings = await getQueryManager()
          .createQueryBuilder(Review, "review")
          .select([
            "ROUND(AVG(review.rating),1) AS average_rating",
            "COUNT(review.id) AS rating_count",
          ])
          .where(
            "review.entity_id = :doctorId AND review.entity_type = :type",
            {
              doctorId,
              type: REVIEW_ENTITY_TYPE.DOCTOR,
            }
          )
          .getRawOne();
        // this.utilityService.parseJSONFields(ratings);

        await redisClient.set(
          `${REDIS_KEYS.DOCTOR_RATING}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
          JSON.stringify(ratings),
          {
            EX: EXPIRY.ONE_DAY, // 1 day
          }
        );

        return ratings;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorCitations(doctorId: number) {
    try {
      if (!doctorId) return [];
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

        // citations.forEach((obj) => this.utilityService.parseJSONFields(obj));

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

  async searchDoctors(keyword: string) {
    try {
      if (keyword) {
        const redisKey = `${REDIS_KEYS.SEARCH_DOCTORS}:${ASSISTED_KEYS.KEYWORD}#${keyword}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchDoctors.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchDoctors.name);
          const result = await getQueryManager()
            .createQueryBuilder(Doctor, "doctor")
            .select([
              "doctor.id AS id",
              "doctor.first_name AS first_name",
              "doctor.middle_name AS middle_name",
              "doctor.last_name AS last_name",
              "city.name AS city_name",
              "CONCAT(doctor.first_name, COALESCE(CONCAT(' ', doctor.middle_name), ''), COALESCE(CONCAT(' ', doctor.last_name), '')) AS full_name",
              "slug.slug AS slug",
            ])
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = doctor.id AND slug.sluggable_type = 'Doctor'"
            )
            .leftJoin("doctor.city", "city", "city.id = doctor.city_id")
            .where(
              "CONCAT(doctor.first_name, COALESCE(CONCAT(' ', doctor.middle_name), ''), COALESCE(CONCAT(' ', doctor.last_name), '')) LIKE :keyword",
              { keyword: `${keyword}%` }
            )
            .andWhere("doctor.status_id = 1")
            .limit(5)
            .getRawMany();

          result.forEach((obj) => this.utilityService.parseJSONFields(obj));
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

  async searchAssociatedFacilitiesByDoctorId(id: number) {
    try {
      if (id) {
        const redisKey = `${REDIS_KEYS.SEARCH_FACILITIES}:${ASSISTED_KEYS.DOCTOR_ID}#${id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchDoctors.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchDoctors.name);
          const result = await getQueryManager()
            .createQueryBuilder(DoctorVisit, "visits")
            .select([
              "visits.facility_id AS id",
              "facility.name AS name",
              "city.name AS city_name",
            ])
            .innerJoin(Facility, "facility", "facility.id = visits.facility_id")
            .leftJoin(City, "city", "city.id = facility.city_id")
            .where("visits.doctor_id = :id", { id })
            .getRawMany();

          result.forEach((obj) => this.utilityService.parseJSONFields(obj));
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

  async searchDoctorById(id: string) {
    try {
      if (id) {
        const redisKey = `${REDIS_KEYS.SEARCH_DOCTORS}:${ASSISTED_KEYS.DOCTOR_ID}#${id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.searchDoctorById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.searchDoctorById.name);
          const result = await getQueryManager()
            .createQueryBuilder(Doctor, "doctor")
            .select([
              "doctor.id AS id",
              "CONCAT(COALESCE(doctor.title_name, ''), COALESCE(CONCAT(' ', doctor.first_name), ''), COALESCE(CONCAT(' ', doctor.middle_name), ''), COALESCE(CONCAT(' ', doctor.last_name), '')) AS full_name",
              "slug.slug AS slug",
              "doctor.phone AS phone",
              "doctor.phone AS phone",
              "doctor.whatsapp_number AS whatsapp_number",
              "media.name AS media",
              "doctor.gmb_review_url AS gmb_review_url",
              "doctor.gmb_profile_url AS gmb_profile_url",
            ])
            .leftJoin(
              Media,
              "media",
              "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = doctor.id AND slug.sluggable_type = 'Doctor'"
            )
            .leftJoin("doctor.doctor_phone", "docPhone")
            .where("doctor.id = :id", { id })
            .getRawOne();

          this.utilityService.parseJSONFields(result);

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

  async getAnswersOfDoctor(doctorId: number, limit?: number) {
    try {
      if (!doctorId) return [];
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
          "question.title AS title",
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
          "answer.author_id = :doctorId AND answer.author_type = 'Doctor' AND answer.status_id = 1 AND question.status_id = 1",
          {
            doctorId: doctorId,
          }
        )
        .orderBy("answer.created_at", "DESC");
      if (limit) answers.limit(limit);
      answers = await answers.getRawMany();
      // answers.forEach((obj) => this.utilityService.parseJSONFields(obj));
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

  // async getDoctorByPhoneNumber(phone: string) {
  //   try {
  //     const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.DOCTOR_PHONE}#${phone}`;
  //     // const cacheResults = await redisClient.get(redisKey);
  //     const cacheResults = null;

  //     if (cacheResults) {
  //       logCacheHit(ENTITY.AREA, this.getDoctorByPhoneNumber.name);

  //       return JSON.parse(cacheResults);
  //     } else {
  //       logCacheMiss(ENTITY.AREA, this.getDoctorByPhoneNumber.name);
  //       const doctor = await getQueryManager()
  //         .createQueryBuilder(Doctor, "doctor")
  //         .select(["doctor.id"])
  //         // .innerJoin(
  //         //   DoctorWidgetKeys,
  //         //   "doctorWidget",
  //         //   "doctorWidget.doctor_id = doctor.id"
  //         // )
  //         .innerJoin(
  //           DoctorPhone,
  //           "doc_phone",
  //           "doc_phone.doctor_id = doctor.id"
  //         )
  //         .where(
  //           "doctor.phone = :phone OR doc_phone.phone = :phone OR doctor.whatsapp_number = :phone",
  //           { phone }
  //         )
  //         .getRawOne();
  //       // this.utilityService.parseJSONFields(doctor);
  //       if (doctor)
  //         await redisClient.set(redisKey, JSON.stringify(doctor), {
  //           EX: EXPIRY.THIRTY_DAYS, //30 days
  //         });

  //       return doctor;
  //     }
  //   } catch (error: any) {
  //     handleDbException(error);
  //   }
  // }

  async getDoctorByPhoneNumber(phone: string) {
    try {
      // const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.DOCTOR_PHONE}#${phone}`;
      
      // Temporarily disabling Redis cache for debugging
      const cacheResults = null; // await redisClient.get(redisKey);
  
      if (cacheResults) {
        logCacheHit(ENTITY.AREA, this.getDoctorByPhoneNumber.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.AREA, this.getDoctorByPhoneNumber.name);
  
        // Step 1: Check if phone exists in doctor_phones
        const phoneRecord = await getQueryManager()
          .createQueryBuilder(DoctorPhone, "doc_phone")
          .select(["doc_phone.doctor_id"])
          .where("doc_phone.phone = :phone", { phone })
          .andWhere("doc_phone.deleted_at IS NULL") // Ensure it's not soft deleted
          .getRawOne();
  
        if (!phoneRecord) {
          console.log("Phone number not found in doctor_phones.");
          return { success: false, message: "Doctor not found for this Mobile Number" };
        }

  
        // Step 2: Return doctor_id directly
        console.log("Doctor ID found:", phoneRecord.doc_phone_doctor_id);
        return { success: true, doctor_id: phoneRecord.doc_phone_doctor_id };
      }
    } catch (error: any) {
      console.error("Database error:", error);
      handleDbException(error);
    }
  }

  // async getDoctorByEmail(email: string) {
  //     try {
  //         const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.DOCTOR_EMAIL}#${email}`;
  //         // const cacheResults = await redisClient.get(redisKey);
  //         const cacheResults = null;

  //         if (cacheResults) {
  //             logCacheHit(ENTITY.AREA, this.getDoctorByEmail.name);
  //             return JSON.parse(cacheResults);
  //         } else {
  //             logCacheMiss(ENTITY.AREA, this.getDoctorByEmail.name);
  //             const doctor = await getQueryManager()
  //                 .createQueryBuilder(Doctor, "doctor")
  //                 .select(["doctor.id"])
  //                 // .innerJoin(
  //                 //     DoctorWidgetKeys,
  //                 //     "doctorWidget",
  //                 //     "doctorWidget.doctor_id = doctor.id"
  //                 // )
  //                 .innerJoin(
  //                   DoctorEmail,
  //                     "doc_email",
  //                     "doc_email.doctor_id = doctor.id"
  //                 )
  //                 .where(
  //                     "doctor.email = :email OR doc_email.email = :email",
  //                     { email }
  //                 )
  //                 .getRawOne();

  //             if (doctor)
  //                 await redisClient.set(redisKey, JSON.stringify(doctor), {
  //                     EX: EXPIRY.THIRTY_DAYS, // 30 days
  //                 });

  //             return doctor;
  //         }
  //     } catch (error: any) {
  //         handleDbException(error);
  //     }
  // }

  async getDoctorByEmail(email: string) {
    try {
      // const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.DOCTOR_EMAIL}#${email}`;
      
      // Temporarily disable Redis cache for debugging
      const cacheResults = null; // await redisClient.get(redisKey);
  
      if (cacheResults) {
        logCacheHit(ENTITY.AREA, this.getDoctorByEmail.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.AREA, this.getDoctorByEmail.name);
  
        // Step 1: Check if email exists in doctor_emails
        const emailRecord = await getQueryManager()
          .createQueryBuilder(DoctorEmail, "doc_email")
          .select(["doc_email.doctor_id"])
          .where("doc_email.email = :email", { email })
          .andWhere("doc_email.deleted_at IS NULL") // Ensure it's not soft deleted
          .getRawOne();
  
        if (!emailRecord) {
          console.log("Email not found in doctor_emails.");
          return { success: false, message: "Doctor not found for this Email" };
        }
  
        // Step 2: Return doctor_id directly
        console.log("Doctor ID found:", emailRecord.doc_email_doctor_id);
        return { success: true, doctor_id: emailRecord.doc_email_doctor_id };
      }
    } catch (error: any) {
      console.error("Database error:", error);
      handleDbException(error);
    }
  }



  async getDoctorByUUIDKey(doctorKey: string) {
    try {
      if (doctorKey) {
        const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.KEY}#${doctorKey}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getDoctorByUUIDKey.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getDoctorByUUIDKey.name);
          const result = await getQueryManager()
            .createQueryBuilder(DoctorWidgetKeys, "doctorWidgetKeys")
            .select([
              "doctorWidgetKeys.doctor_id AS doctor_id",
              "doctor",
              "CONCAT(COALESCE(doctor.title_name, ''), COALESCE(CONCAT(' ', doctor.first_name), ''), COALESCE(CONCAT(' ', doctor.middle_name), ''), COALESCE(CONCAT(' ', doctor.last_name), '')) AS doctor_full_name",
              "city",
              "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'name', facility.name, 'city', facility_city.name, 'area', facility_area.name)) AS facilities",
              "facility_city",
              "facility_area",
              "media.name AS media",
              "slug.slug AS slug",
              "city_slug.slug AS city_slug",
            ])
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = doctorWidgetKeys.doctor_id"
            )
            .leftJoin(
              "doctor.media",
              "media",
              "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            )
            .leftJoin(City, "city", "city.id = doctor.city_id")
            .leftJoin(
              Slug,
              "city_slug",
              "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = doctor.id AND slug.sluggable_type = 'Doctor'"
            )
            .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
            .leftJoin(
              Facility,
              "facility",
              "docVisit.facility_id = facility.id"
            )
            .leftJoin(
              "facility.slug",
              "facilitySlug",
              "facilitySlug.sluggable_type = 'Facility'"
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
            .where("doctorWidgetKeys.key = :doctorKey", { doctorKey })
            .getRawOne();
          console.log(result);
          this.utilityService.parseJSONFields(result);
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

  async getDoctorDetailsById(doctorId: number) {
    try {
      if (doctorId) {
        const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorDetailsById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorDetailsById.name);
          const result = await getQueryManager()
            .createQueryBuilder(Doctor, "doctor")
            .select([
              "doctor.id AS doctor_id",
              "doctor",
              "city",
              "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'name', facility.name, 'city', facility_city.name, 'area', facility_area.name)) AS facilities",
              "facility_city",
              "facility_area",
              "media.name AS media",
              "slug.slug AS slug",
              "city_slug.slug AS city_slug",
            ])
            .leftJoin(
              "doctor.media",
              "media",
              "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            )
            .leftJoin(City, "city", "city.id = doctor.city_id")
            .leftJoin(
              Slug,
              "city_slug",
              "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = doctor.id AND slug.sluggable_type = 'Doctor'"
            )
            .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
            .leftJoin(
              Facility,
              "facility",
              "docVisit.facility_id = facility.id"
            )
            .leftJoin(
              "facility.slug",
              "facilitySlug",
              "facilitySlug.sluggable_type = 'Facility'"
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
            .where("doctor.id = :doctorId", { doctorId })
            .getRawOne();
          this.utilityService.parseJSONFields(result);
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

  // async getDoctorSpecializations(doctorId: number) {
  //   try {
  //     return await getQueryManager()
  //       .createQueryBuilder(SpecializationOwner, "spec_owner")
  //       .select(["specialization"])
  //       .innerJoin(Specialization, "specialization", "specialization.id = spec_owner.specialization_id")
  //       .where("spec_owner.specialization_owners_id = :doctorId AND spec_owner.specialization_owners_type = 'Doctor'", { doctorId })
  //       .getRawMany()
  //   } catch (error: any) {
  //     handleDbException(error);
  //   }
  // }

  async getDoctorListedUrls(doctorId: number) {
    try {
      const stringifiedDoctorId = JSON.stringify(doctorId);
      // Now use the doctorId in the SQL query for pages
      const res = await getQueryManager()
        .createQueryBuilder(Page, "pages")
        .select("JSON_ARRAYAGG(pages.url) as url")
        .where(
          "JSON_CONTAINS(json_extract(meta_data, '$.ordered_doctors[*].id'), :doctorId)",
          { doctorId: stringifiedDoctorId }
        )
        .getRawOne();
      this.utilityService.parseJSONFields(res);
      return res;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getPromotedDoctorsPhoneNumbersFromDoctorIds(doctorIds: number[]) {
    try {
      const redisKey = `${REDIS_KEYS.DOCTOR_PHONE}:${ASSISTED_KEYS.DOCTOR_IDS}#${doctorIds}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(
          ENTITY.AREA,
          this.getPromotedDoctorsPhoneNumbersFromDoctorIds.name
        );

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(
          ENTITY.AREA,
          this.getPromotedDoctorsPhoneNumbersFromDoctorIds.name
        );
        const result = await getQueryManager()
          .createQueryBuilder(Doctor, "doctor")
          .select([
            "CASE WHEN doctor.phone IS NOT NULL THEN doctor.phone ELSE docPhone.phone END AS phone",
            "doctor.whatsapp_number AS whatsapp_number",
          ])
          .leftJoin(DoctorPhone, "docPhone", "docPhone.doctor_id = doctor.id")
          .where("doctor.id IN (:...doctorIds)", { doctorIds })
          .andWhere("doctor.promotion = 1")
          .getRawMany();

        // result.forEach((obj) => this.utilityService.parseJSONFields(obj));

        if (result)
          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.THIRTY_DAYS, //30 days
          });

        return result;
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getDoctorActionables(
    doctorId: number,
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
          "actionables.entity_id = :doctorId AND actionables.entity_type = :type",
          { doctorId, type: _.startCase(ENTITY.DOCTOR.toLowerCase()) }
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
        //}
        // else {
        //   startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");

        //   endDate = moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");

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
      // result.forEach((obj) => this.utilityService.parseJSONFields(obj));
      return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSalesEmpDoctorActivity(doctorProfileIds: number, date: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Doctor, "doctor")
        .select([
          "doctor.id AS id",
          "doctor.first_name AS first_name",
          "doctor.middle_name AS middle_name",
          "doctor.last_name AS last_name",
          "COUNT(DISTINCT answer.id) AS answer_count",
          "COUNT(DISTINCT review.id) AS review_count",
        ])
        .leftJoin(
          Answer,
          "answer",
          "answer.author_id = doctor.id AND answer.author_type = 'Doctor' AND answer.created_at >= :startDate AND answer.created_at <= :endDate AND doctor.is_mobile_app_user = 1",
          {
            startDate: `${date} 00:00:00`,
            endDate: `${date} 23:59:59`,
          }
        )
        .leftJoin(
          Review,
          "review",
          "review.entity_id  = doctor.id AND review.entity_type = 'Doctor' AND review.created_at >= :startDate AND review.created_at <= :endDate",
          {
            startDate: `${date} 00:00:00`,
            endDate: `${date} 23:59:59`,
          }
        )
        .where("doctor.status_id = 1 AND doctor.id IN (:...doctorProfileIds)", {
          doctorProfileIds,
        })
        .groupBy("doctor.id")
        .getRawMany();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorAboutSection(doctorId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(ProfileEntities, "profileEntity")
        .select("content AS content")
        .where(
          "entity_id = :doctorId AND entity_type='Doctor' AND status_id=1",
          { doctorId }
        )
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }
  //* For Mobile App
  //! Do not edit
  async getAreaDoctorIds(areaId: number, serviceId: number, doctorId: number) {
    try {
      const areaIds = await this.areaRepo.getNearByAreaIds(areaId);
      const getDoctorPoints = await getQueryManager()
        .createQueryBuilder(Doctor, "doctor")
        .select(["doctor.id AS doctorId", "doctor.points AS points"])
        .where("doctor.id = :doctorId", {
          doctorId,
        })
        .getRawOne();

      let doctorIdsObj: {
        doctorId: number;
      }[] = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "doctor_visits")
        .select(["doctor.id AS doctorId", "doctor.points AS points"])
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
        .getRawMany();
      doctorIdsObj = [...doctorIdsObj, getDoctorPoints];

      doctorIdsObj = _.uniqBy(doctorIdsObj, "doctorId");
      doctorIdsObj = _.orderBy(doctorIdsObj, ["points"], ["desc"]);

      let doctorIds: number[] = doctorIdsObj.map(
        (obj: { doctorId: number }) => {
          return obj.doctorId;
        }
      );

      const MyPosition =
        doctorIds.indexOf(doctorId) === -1
          ? 1
          : doctorIds.indexOf(doctorId) + 1;
      return { doctorIds, myPosition: MyPosition };
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getTranslatedDoctorById(
    docId: number | undefined,
    lang_code: string
  ): Promise<DoctorProfileTranslation | null> {
    try {
      let result: DoctorProfileTranslation | null = null;

      if (docId && lang_code) {
        const redisKey = `${REDIS_KEYS.TRANSLATED_DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_ID}#${docId}:${ASSISTED_KEYS.LANG_CODE}#${lang_code}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getTranslatedDoctorById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getTranslatedDoctorById.name);
          const translatedDoctor = await freegetQueryManager()
            .createQueryBuilder(
              DoctorProfileTranslation,
              "doctorProfileTranslation"
            )
            .select([
              "doctorProfileTranslation.id AS id",
              "doctorProfileTranslation.translation AS translation",
            ])
            .where(
              "doctorProfileTranslation.translatable_type = 'Doctor' AND doctorProfileTranslation.translatable_id = :docId",
              { docId }
            )
            .andWhere("doctorProfileTranslation.language_code = :langCode", {
              langCode: lang_code,
            })
            .getRawOne();

          this.utilityService.parseJSONFields(translatedDoctor);

          if (translatedDoctor?.id) {
            result = translatedDoctor;
            await redisClient.set(redisKey, JSON.stringify(translatedDoctor), {
              EX: EXPIRY.ONE_DAY,
            });
          }
        }
      }
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  //For Mobile App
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

      result = await Promise.all(
        result.map(async (page) => {
          const myrank = (
            await this.getAreaDoctorIds(page.area_id, page.service_id, doctorId)
          )?.myPosition;
          return { ...page, myrank };
        })
      );
      return result;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  attachFilter<T extends SelectQueryBuilder<Doctor>>(
    filteringObj: FilteringObj,
    doctorQueryBuilder: T
  ) {
    if (
      !_.isEmpty(
        _.omitBy(
          filteringObj,
          _.overSome([_.isNil, _.isNaN, _.isUndefined, _.isNull])
        )
      )
    ) {
      if (filteringObj?.gender) {
        doctorQueryBuilder.andWhere("doctor.gender = :gender", {
          gender: _.startCase(filteringObj.gender.toLowerCase()),
        });
      }

      if (filteringObj?.experience) {
        const years = parseInt(filteringObj.experience, 10);
        const calculatedExperience = new Date().getFullYear() - years;

        doctorQueryBuilder.andWhere("doctor.start_year <= :experience", {
          experience: calculatedExperience,
        });
      }

      if (filteringObj?.answer_count) {
        doctorQueryBuilder.andWhere(
          `(SELECT COUNT(DISTINCT answer.id) FROM answers answer WHERE answer.author_id = doctor.id AND answer.author_type = 'Doctor' AND answer.status_id = 1) > :answer_count`,
          {
            answer_count: filteringObj.answer_count,
          }
        );
      }

      if (filteringObj?.rating) {
        const ratingLowerLimit = filteringObj.rating;
        const ratingUpperLimit = parseInt(filteringObj.rating, 10) + 1;

        doctorQueryBuilder.andWhere(
          `(SELECT AVG(review.rating) FROM reviews review WHERE review.entity_id = doctor.id AND review.entity_type = 'Doctor' AND review.status_id = 1) BETWEEN :lower_limit AND :upper_limit`,
          {
            lower_limit: ratingLowerLimit,
            upper_limit: ratingUpperLimit,
          }
        );
      }

      if (
        filteringObj?.sort &&
        filteringObj?.sort === SORTING.RATING_HIGH_TO_LOW
      ) {
        doctorQueryBuilder.orderBy(
          `(SELECT AVG(review.rating) FROM reviews review WHERE review.entity_id = doctor.id AND review.entity_type = 'Doctor' AND review.status_id = 1)`,
          "DESC"
        );
      }

      if (
        filteringObj?.sort &&
        filteringObj?.sort === SORTING.EXPERIENCE_HIGH_TO_LOW
      ) {
        doctorQueryBuilder.orderBy("doctor.start_year", "ASC");
      }
    }
    return doctorQueryBuilder;
  }

  async getDoctorIdBySlug(docSlug: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Doctor, "doctor")
        .select("doctor.id AS id")
        .innerJoin(
          Slug,
          "slug",
          "slug.slug = :docSlug and slug.sluggable_type = 'Doctor'",
          { docSlug }
        )
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorCityId(doctorSlug: string) {
    try {
      if (!doctorSlug) throw new Error("Doctor Slug not provided");

      let doctor: any = await getQueryManager()
        .createQueryBuilder(Doctor, "doctor")
        .select(["doctor.id AS id", "doctor.city_id AS city_id"])
        .innerJoin("doctor.slug", "slug")
        .where("slug.sluggable_type = 'Doctor' AND slug.slug = :doctorSlug", {
          doctorSlug,
        })
        .andWhere("doctor.status_id = 1")
        .getRawOne();

      return doctor;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorUUIDKeyById(doctorId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(DoctorWidgetKeys, "doctorWidgetKey")
        .select("doctorWidgetKey.key AS widgetKey")
        .where("doctor_id = :doctorId", { doctorId })
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getFaqsById(faqIds: any[]) {
    try {
      let result: { label: string; data: {}[] } = {
        label: "Frequently Asked Questions",
        data: [],
      };
      let faqs: {
        answer_string: string;
        id: number;
        question: string;
        answer: string;
      }[] = [];
      if (faqIds?.length > 0) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_FAQS}#${faqIds}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FAQ, this.getFaqsById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FAQ, this.getFaqsById.name);

          faqs = await getQueryManager()
            .createQueryBuilder(Faq, "faq")
            .select([
              "faq.id AS id",
              "faq.question AS question",
              "faq.answer AS answer",
            ])
            .where("faq.id IN (:...faqIds)", { faqIds })
            .andWhere("faq.status_id = 1")
            .orderBy("faq.updated_at", "DESC")
            .getRawMany();

          faqs.map((faq) => {
            faq.answer_string = faq.answer.replace(/<\/?[^>]+(>|$)/g, ""); // Remove HTML tags
          });
        }
        result.data = faqs;
      }
      await redisClient.set(
        `${REDIS_KEYS.RELATED_FAQS}#${faqIds}`,
        JSON.stringify(result),
        {
          EX: EXPIRY.ONE_DAY,
        }
      );
      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getDoctorVisits(doctorId: number): Promise<{ facility_id: number }[]> {
    try {
      const visits = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "doctor_visit")
        .select(["doctor_visit.facility_id AS facility_id"]) // ✅ Ensure correct alias
        .where("doctor_visit.doctor_id = :doctorId", { doctorId })
        .getRawMany();

      console.log(`🔎 Raw facility IDs for doctor ${doctorId}:`, visits);

      // Extract and convert facility_id correctly
      let facilityIds: number[] = visits
        .map(visit => {
          const facilityId = Number(visit.facility_id); // ✅ Extract property correctly
          console.log(`🔹 Processing facility ID:`, facilityId);
          return facilityId;
        })
        .filter(id => !isNaN(id)); // ✅ Remove invalid values

      console.log(`🏥 Valid Facility IDs for doctor ${doctorId}:`, facilityIds);
      return facilityIds.map(id => ({ facility_id: id }));
    } catch (error) {
      console.error(`❌ Error fetching doctor visits:`, error);
      return [];
    }
}

async getSlugsByFacilityIds(facilityIds: number[]): Promise<{ slug: string }[]> {
  try {
    console.log(`🔍 Fetching slugs for facility IDs:`, facilityIds);

    const slugs = await getQueryManager()
      .createQueryBuilder()
      .select(["slug"])
      .from("slugs", "slugs")
      .where("slugs.sluggable_id IN (:...facilityIds) AND slugs.sluggable_type = 'Facility'", { facilityIds })
      .getRawMany();

    console.log(`🏥 Retrieved Facility Slugs:`, slugs);
    return slugs;
  } catch (error) {
    console.error(`❌ Error fetching facility slugs:`, error);
    return [];
  }
}

  async getDoctorSlug(doctorId: number): Promise<{ slug: string }[]> {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .select(["slug"])
        .from("slugs", "slugs")
        .where("slugs.sluggable_id = :doctorId AND slugs.sluggable_type = 'Doctor'", { doctorId })
        .getRawMany();
    } catch (error) {
      console.error(`❌ Error fetching doctor slug:`, error);
      return [];
    }
  }
}

export default DoctorRepository;


