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
} from "../entity";
import { container } from "../loaders/container";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import DbException from "../exceptions/Db.exception";
import { DOCTORLISTINGTYPE } from "../utils/listingType.util";
import { DoctorRating } from "../entity/doctorRating.entity";
import { DoctorReview } from "../entity/doctorReview";
import {
  ASSISTEDKEYSENUM,
  REDISKEYS,
} from "../utils/enums/redisQueryParameters.enum";
import { redisClient } from "../loaders/redis";
import Logger from "../loaders/logger";

class DoctorRepository {
  protected locationRepo = container.cradle.locationRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected queryRepo = container.cradle.queryRepo;
  protected topCityIdsIndia = [2707, 706, 1558, 3659, 4460, 2763, 783, 5583];
  protected topCityIdsTurkey = [40690, 40331, 40349, 40468, 40708];

  async getDoctorById(docId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${docId}`
      );
      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${docId}`
        );
        return JSON.parse(cacheResults);
      } else {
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
            `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${docId}`,
            JSON.stringify(result),
            {
              EX: 60 * 60 * 24 * 7,
            }
          );
        Logger.debug(
          "CACHE_MISS:",
          `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${docId}`
        );
        return result;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorReviews(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_REVIEWS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let reviews = await getQueryManager()
          .createQueryBuilder(DoctorReview, "review")
          .select([
            "JSON_ARRAYAGG(JSON_OBJECT('full_name', review.full_name, 'review', review.review, 'anonymity', review.anonymity, 'service_name', service.name, 'rating', rating.rating, 'created_at', DATE_FORMAT(review.created_at, '%d/%m/%Y'))) AS reviews",
          ])
          .leftJoin(Service, "service", "service.id = review.service_id")
          .leftJoin(DoctorRating, "rating", "rating.id = review.rating_id")
          .where("review.doctor_id = :doctorId", { doctorId })
          .groupBy("review.doctor_id") // Group by doctor_id
          .orderBy("review.created_at", "DESC")
          .getRawOne();

        if (reviews)
          await redisClient.set(
            `${REDISKEYS.DOCTOR_REVIEWS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`,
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

  async addRating(doctorId: number, rating: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorRating)
        .values({
          doctor_id: doctorId,
          rating: rating,
          created_at: new Date(),
        })
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async addReview(doctorId: number, body: DoctorReview & DoctorRating) {
    try {
      const rating = await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorRating)
        .values({
          doctor_id: doctorId,
          rating: body.rating,
          created_at: new Date(),
        })
        .execute();

      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(DoctorReview)
        .values({
          doctor_id: doctorId,
          review: body.review,
          full_name: body.full_name,
          anonymity: body.anonymity,
          service_id: body.service_id,
          rating_id: rating?.raw?.insertId,
        })
        .execute();
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getServicesBasedLinksOfCountry(
    countryOrCity: number,
    serviceIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.SERVICE_BASED_LINKS}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${countryOrCity}:${ASSISTEDKEYSENUM.SERVICE_IDS}#${serviceIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let services = getQueryManager()
          .createQueryBuilder(Service, "service")
          .select(["service.name AS service_name", "slug.slug AS slug"])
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
          .andWhere("serviceProvider.service_id IN (:...serviceIds)", {
            serviceIds,
          })
          .groupBy("service.name");
        if (countryOrCity !== 101)
          services.having("COUNT(DISTINCT doctor.id) > 5");
        else {
          services.having("COUNT(DISTINCT doctor.id) > 100");
        }
        const servicesList = await services.limit(10).getRawMany();
        await redisClient.set(
          `${REDISKEYS.SERVICE_BASED_LINKS}:${ASSISTEDKEYSENUM.COUNTRY_ID}#${countryOrCity}:${ASSISTEDKEYSENUM.SERVICE_IDS}#${serviceIds}`,
          JSON.stringify(servicesList),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );

        return servicesList;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getServicesBasedLinksOfCity(
    countryOrCity: number,
    serviceIds: number[]
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.SERVICE_BASED_LINKS}:${ASSISTEDKEYSENUM.CITY_ID}#${countryOrCity}:${ASSISTEDKEYSENUM.SERVICE_IDS}#${serviceIds}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let services = getQueryManager()
          .createQueryBuilder(Service, "service")
          .select(["service.name AS service_name", "slug.slug AS slug"])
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
          .andWhere("serviceProvider.service_id IN (:...serviceIds)", {
            serviceIds,
          })
          .groupBy("service.name");
        services.having("COUNT(DISTINCT doctor.id) > 5");

        const servicesList = await services.limit(10).getRawMany();

        await redisClient.set(
          `${REDISKEYS.SERVICE_BASED_LINKS}:${ASSISTEDKEYSENUM.CITY_ID}#${countryOrCity}:${ASSISTEDKEYSENUM.SERVICE_IDS}#${serviceIds}`,
          JSON.stringify(servicesList),
          {
            EX: 60 * 60 * 24 * 15,
          }
        );

        return servicesList;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorListing(
    customPage: Page,
    { specializationOrService, countryOrCity, area, pageType },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_LISTING}:${ASSISTEDKEYSENUM.SPECIALIZATION_OR_SERVICE}:${specializationOrService?.sluggable_type}:${specializationOrService?.slug}:${specializationOrService?.sluggable_id}:${ASSISTEDKEYSENUM.COUNTRY_ID_OR_CITY_ID}#${countryOrCity}:${ASSISTEDKEYSENUM.AREA_ID}#${area?.sluggable_id}:${ASSISTEDKEYSENUM.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTEDKEYSENUM.PAGE_TYPE}:${pageType}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const QueryBuilder = getQueryManager().createQueryBuilder(
          Doctor,
          "doctor"
        );
        let doctors = QueryBuilder.select(["doctor.id AS id"]).where(
          "doctor.status_id = 1"
        );

        switch (true) {
          case [DOCTORLISTINGTYPE.SPECIALIZATION_COUNTRY.valueOf()].includes(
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
          case [DOCTORLISTINGTYPE.SPECIALIZATION_CITY.valueOf()].includes(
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
          case [DOCTORLISTINGTYPE.SPECIALIZATION_AREA.valueOf()].includes(
            pageType
          ):
            let firstLevelAreaIds: number[] = await this.areaRepo.nearByAreaIds(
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
          case [DOCTORLISTINGTYPE.SERVICE_COUNTRY.valueOf()].includes(pageType):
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
          case [DOCTORLISTINGTYPE.SERVICE_CITY.valueOf()].includes(pageType):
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
          case [DOCTORLISTINGTYPE.SERVICE_AREA.valueOf()].includes(pageType):
            {
              let firstLevelAreaIds = await this.areaRepo.nearByAreaIds(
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

        const OrderedDoctorsObj = customPage?.meta_data?.ordered_doctors;
        let orderedDoctorIds: number[] = [];

        if (OrderedDoctorsObj?.length > 0) {
          orderedDoctorIds = _.map(OrderedDoctorsObj, "id").reverse();
          doctors = doctors
            .orderBy(`field(doctor.id, ${orderedDoctorIds})`, "DESC")
            .orWhere("doctor.id IN (:...orderedDoctorIds)", {
              orderedDoctorIds,
            });
        }

        let ResultedDoctors = await doctors
          .innerJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
          // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
          .innerJoin(Facility, "facility", "docVisit.facility_id = facility.id")
          .groupBy("doctor.id")
          .getRawMany();

        let ResultedDoctorIds: number[] = [];
        ResultedDoctorIds = _.map(ResultedDoctors, "id");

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
              "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
            )
            .innerJoin(
              "doctor.slug",
              "docSlug",
              "docSlug.sluggable_type = 'Doctor'"
            )
            .innerJoin(
              DoctorVisit,
              "docVisit",
              "docVisit.doctor_id = doctor.id"
            )
            // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
            .innerJoin(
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
            .where("doctor.id IN (:...ResultedDoctorIds)", {
              ResultedDoctorIds,
            })
            .andWhere("doctor.status_id = 1");

          if (orderedDoctorIds.length > 0) {
            doctorsArr = doctorsArr.orderBy(
              `field(doctor.id, ${ResultedDoctorIds})`
            );
          } else {
            doctorsArr = doctorsArr.orderBy("doctor.start_year", "ASC");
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
              custom_page_meta: _.find(OrderedDoctorsObj, (meta) => {
                if (doctor.id === meta?.id) return true;
              }),
            };
          });
        }

        const total = await QueryBuilder.getCount();
        const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
        await redisClient.set(
          `${REDISKEYS.DOCTOR_LISTING}:${ASSISTEDKEYSENUM.SPECIALIZATION_OR_SERVICE}:${specializationOrService?.sluggable_type}:${specializationOrService?.slug}:${specializationOrService?.sluggable_id}:${ASSISTEDKEYSENUM.COUNTRY_ID_OR_CITY_ID}#${countryOrCity}:${ASSISTEDKEYSENUM.AREA_ID}#${area?.sluggable_id}:${ASSISTEDKEYSENUM.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTEDKEYSENUM.PAGE_TYPE}:${pageType}`,
          JSON.stringify(new PageDto(doctorsArr, pageMetaDto)),
          {
            EX: 60 * 60 * 24 * 3,
          }
        );
        return new PageDto(doctorsArr, pageMetaDto);
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getListingFaqs(specializationOrService: Slug) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.FAQS}:${ASSISTEDKEYSENUM.SPECIALIZATION_OR_SERVICE}:${specializationOrService.sluggable_type}#${specializationOrService.sluggable_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
          `${REDISKEYS.FAQS}:${ASSISTEDKEYSENUM.SPECIALIZATION_OR_SERVICE}:${specializationOrService.sluggable_type}#${specializationOrService.sluggable_id}`,
          JSON.stringify(faqs),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return faqs;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  customSort(area: number, match: number): number {
    if (area === match) {
      return 0;
    } else {
      return 1;
    }
  }

  async getDoctorBySlug(doctorSlug: string) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_SLUG}:${doctorSlug}`
      );
      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_SLUG}:${doctorSlug}`
        );
        return JSON.parse(cacheResults);
      } else {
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
          `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_SLUG}:${doctorSlug}`,
          JSON.stringify(doctor),
          {
            EX: 60 * 60 * 24 * 2,
          }
        );
        Logger.debug(
          "CACHE_MISS:",
          `${REDISKEYS.DOCTOR_PROFILE}:${ASSISTEDKEYSENUM.DOCTOR_SLUG}:${doctorSlug}`
        );
        return doctor;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorSpecializations(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );

      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
        );
        return JSON.parse(cacheResults);
      }
      let specializations: any = await getQueryManager()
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
      Logger.debug(
        "CACHE_MISS:",
        `${REDISKEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );
      await redisClient.set(
        `${REDISKEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`,
        JSON.stringify(specializations),
        {
          EX: 60 * 60 * 24 * 3,
        }
      );
      return specializations;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorServices(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_SERVICES}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );

      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_SERVICES}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
        );
        return JSON.parse(cacheResults);
      }
      let services: any = await getQueryManager()
        .createQueryBuilder(ServiceProvider, "serProvider")
        .select(["service.name AS name", "service.description AS description"])
        .leftJoin(Service, "service", "service.id = serProvider.service_id")
        .where(
          "serProvider.service_providers_id = :doctorId AND serProvider.service_providers_type = 'Doctor'",
          { doctorId }
        )
        .getRawMany();
      Logger.debug(
        "CACHE_MISS:",
        `${REDISKEYS.DOCTOR_SERVICES}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );
      await redisClient.set(
        `${REDISKEYS.DOCTOR_SERVICES}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`,
        JSON.stringify(services),
        {
          EX: 60 * 60 * 24 * 3,
        }
      );
      return services;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorRatings(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_RATING}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );

      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_RATING}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
        );
        return JSON.parse(cacheResults);
      } else {
        let ratings = await getQueryManager()
          .createQueryBuilder(DoctorRating, "rating")
          .select([
            "ROUND(AVG(rating.rating),1) AS average_rating",
            "COUNT(rating.id) AS rating_count",
          ])
          .where("rating.doctor_id = :doctorId", { doctorId })
          .getRawOne();
        Logger.debug(
          "CACHE_MISS:",
          `${REDISKEYS.DOCTOR_RATING}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
        );
        await redisClient.set(
          `${REDISKEYS.DOCTOR_RATING}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`,
          JSON.stringify(ratings),
          {
            EX: 60 * 60 * 24,
          }
        );
        return ratings;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getDoctorCitations(doctorId: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_CITATION}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
      );

      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_CITATION}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
        );
        return JSON.parse(cacheResults);
      } else {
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
        Logger.debug(
          "CACHE_MISS:",
          `${REDISKEYS.DOCTOR_CITATION}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`
        );
        await redisClient.set(
          `${REDISKEYS.DOCTOR_CITATION}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}`,
          JSON.stringify(citations),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return citations;
      }
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAnswersOfDoctor(doctorId: number, limit?: number) {
    try {
      const cacheResults = await redisClient.get(
        `${REDISKEYS.DOCTOR_ANSWERS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}${
          limit ? `:${ASSISTEDKEYSENUM.LIMIT}#${limit}` : ""
        }`
      );

      if (cacheResults) {
        Logger.debug(
          "CACHE_HIT:",
          `${REDISKEYS.DOCTOR_ANSWERS}:${
            ASSISTEDKEYSENUM.DOCTOR_ID
          }#${doctorId}${limit ? `:${ASSISTEDKEYSENUM.LIMIT}#${limit}` : ""}`
        );
        return JSON.parse(cacheResults);
      }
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
      Logger.debug(
        "CACHE_MISS:",
        `${REDISKEYS.DOCTOR_ANSWERS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}${
          limit ? `:${ASSISTEDKEYSENUM.LIMIT}#${limit}` : ""
        }`
      );
      await redisClient.set(
        `${REDISKEYS.DOCTOR_ANSWERS}:${ASSISTEDKEYSENUM.DOCTOR_ID}#${doctorId}${
          limit ? `:${ASSISTEDKEYSENUM.LIMIT}#${limit}` : ""
        }`,
        JSON.stringify(answers),
        {
          EX: 60 * 60 * 24 * 2,
        }
      );

      return answers;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getAreaDoctorIds(areaId: number, serviceId: number, doctorId: number) {
    try {
      const areaIds = await this.areaRepo.nearByAreaIds(areaId);

      let doctorIds: any = await getQueryManager()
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
      doctorIds = doctorIds.map((obj: any) => {
        return obj.doctorId;
      });
      const MyPosition = doctorIds.indexOf(doctorId) + 1;
      return { doctorIds, myPosition: MyPosition };
    } catch (error: any) {
      throw new DbException({ message: error?.message });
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
      throw new DbException({ message: error?.message });
    }
  }
}

export default DoctorRepository;
