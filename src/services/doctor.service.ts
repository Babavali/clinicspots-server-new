import _ from "lodash";
import { container } from "../loaders/container";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Cost,
  Doctor,
  DoctorAward,
  DoctorEducation,
  DoctorMembership,
  DoctorVisit,
  Facility,
  Page,
  Service,
  Slug,
  Specialization,
} from "../entity";
import { getImageUrl } from "./image.service";
import { PageOptionsDto } from "../dtos";
import { DOCTOR_LISTING_TYPE } from "../utils/listingType.util";
import { getCanonicalUrl } from "../utils/canonical.util";
import { NotFound } from "../exceptions";
import BadRequestException from "../exceptions/badRequest.exception";
import { Review } from "../entity/review.entity";
import { Rating } from "../utils/enums/rating.enum";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import {
  GetAreaEntity,
  GetCategoryEntity,
  GetCityEntity,
  GetCountryEntity,
  GetServiceEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import { sendRedisResponse } from "../utils/index.util";
import LooseObject from "../types/LooseObject";

type MetaData = {
  service?: string;
  specialization?: string;
  category?: string;
  city?: string;
  country?: string;
  area?: string;
  type_text: any;
  geo_text?: string;
};
class DoctorService {
  protected doctorRepo = container.cradle.doctorRepo;
  protected facilityRepo = container.cradle.facilityRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected areaRepo = container.cradle.areaRepo;
  protected cityRepo = container.cradle.cityRepository;
  protected countryRepo = container.cradle.countryRepository;
  protected specializationRepo = container.cradle.specializationRepo;
  protected categoryRepo = container.cradle.categoryRepo;
  protected leadRepository = container.cradle.leadRepository;
  protected costRepo = container.cradle.costRepository;

  async addReview(doctorSlug: string, body: Review) {
    try {
      const doctor = await this.slugRepo.getEntityBySlug(doctorSlug);
      if (
        body.rating === Rating.ONE ||
        body.rating === Rating.TWO ||
        body.rating === Rating.THREE ||
        body.rating === Rating.FOUR ||
        body.rating === Rating.FIVE
      )
        await this.doctorRepo.addReview(doctor?.sluggable_id, body);
      else {
        throw new BadRequestException({ message: "Invalid Rating" });
      }
      return true;
    } catch (error) {
      throw error;
    }
  }

  async getDoctorListing(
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
    { customPage, xPublicUrl }: { customPage: Page; xPublicUrl: string },
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      let specialization: GetSpecEntity = null;
      let service: GetServiceEntity = null;
      let doctors: any = [];
      let metaData: MetaData = {
        service: "",
        specialization: "",
        category: "",
        city: "",
        country: "",
        area: "",
        type_text: "",
        geo_text: "",
      };

      if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
        ].includes(pageType)
      ) {
        specialization = await this.specializationRepo.getSpecializationById(
          specializationOrService?.sluggable_id
        );
      } else if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
        ].includes(pageType)
      ) {
        service = await this.serviceRepo.getServiceById(
          specializationOrService?.sluggable_id
        );

        // TODO(To be Deleted)
        // const category = await this.categoryRepo.getCategoryById(
        //   specializationOrService?.sluggable_id
        // );

        // if (category) {
        //   const specIds: number[] =
        //     await this.categoryRepo.getSpecializationIdsByCategoryId(
        //       category?.id
        //     );

        //   if (specIds && specIds.length > 0) {
        //     specialization =
        //       await this.specializationRepo.getSpecializationById(specIds[0]);
        //   }
        // }
      }

      metaData = await this.setMetaData({
        specialization,
        service,
        metaData,
        specializationOrService,
        countryOrCityId: countryOrCity,
        area,
        pageType,
      });

      doctors = await this.doctorRepo.getDoctorListing(
        customPage,
        { specializationOrService, countryOrCity, area, pageType },
        pageOptionsDto
      );

      // let ratingsTotal: number = 0;
      // let ratingsCount: number = 0;
      const result: any = await Promise.all(
        doctors.data.map(async (doctor) => {
          doctor.memberships = [...new Set(doctor.memberships)];
          doctor.educationsArr = [...new Set(doctor.educationsArr)];

          doctor.experience = _.uniqBy(
            doctor?.experience,
            (obj: {
              role: string;
              organization: string;
              started_at: string;
              ended_at: string;
            }) => obj.organization
          ).map((experience) => {
            return {
              role: experience.role,
              organization: experience.organization,
              started_at: experience.started_at,
              ended_at: experience.ended_at,
            };
          });

          doctor.awards = _.uniqBy(
            doctor?.awards,
            (obj: { name: string; year: string }) => obj.name
          ).map((award) => {
            return {
              name: award.name,
              year: award.year,
            };
          });

          doctor.facilities = _.uniqBy(
            doctor?.facilities,
            (obj: {
              id: number;
              name: string;
              type: string;
              slug: string;
              status_id: number;
              area_id: number;
              city_id: number;
              latitude: number;
              longitude: number;
              fee: number;
              on_call: boolean;
              city_name: string;
              visiting_hours: string;
            }) => obj.slug
          ).map((facility) => {
            return {
              id: facility.id,
              name: facility.name,
              type: facility.type,
              slug: facility.slug,
              status_id: facility.status_id,
              area_id: facility.area_id,
              city_name: facility.city_name,
              city_id: facility.city_id,
              latitude: facility.latitude,
              longitude: facility.longitude,
              fee: facility.fee,
              on_call: facility.on_call,
              visiting_hours: facility.visiting_hours,
            };
          });
          doctor.facilities = doctor?.facilities.filter(
            (facility: { id: number }) => facility.id != null
          );
          // const rating: {
          //   average_rating: number;
          //   rating_count: number;
          // } = await this.getDoctorRatings(
          //   doctor?.id,
          //   Boolean(doctor?.promotion)
          // );

          // if (rating?.average_rating) {
          //   ratingsTotal += rating?.average_rating * rating?.rating_count;
          //   ratingsCount += rating?.rating_count;
          // }

          return {
            id: doctor.id,
            full_name: doctor?.middle_name
              ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
              : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
            slug: doctor?.doctorSlug,
            city_id: doctor?.city_id,
            url: `/doctor/${doctor?.doctorSlug}`,
            bio: await this.getDoctorBioById(doctor.id),
            text_info: doctor?.custom_page_meta?.text_info,
            // TODO (Cache and make it more optimize)
            auto_text_info: await this.getDoctorTextInfo(doctor),
            gender: doctor?.gender,
            promotion: Boolean(doctor?.promotion),
            website: doctor?.website,
            display_picture: doctor?.media
              ? {
                  url: getImageUrl(doctor.media, "doctor_listing_desktop"),
                  alt_text: `${doctor.first_name}'s logo`,
                }
              : {},

            calling_number: doctor?.phone || null,
            memberships:
              doctor?.memberships?.length > 0 ? doctor?.memberships : [],
            emails: doctor?.email || null,
            educations:
              doctor?.educationsArr?.length > 0 ? doctor.educationsArr : [],
            experience: this.getDoctorExperience(doctor?.start_year),
            specializations: await this.fetchDoctorSpecializations(doctor.id),
            services: await this.fetchDoctorServices(doctor.id),
            facilities: await this.getFacilitiesVisited(
              doctor.id,
              doctor?.facilities
            ),
            // ratings: rating,
          };
        })
      );

      const internalLinkings = await Promise.all([
        // this.getNearbyAreaLinks(
        //   metaData,
        //   service,
        //   specialization,
        //   area,
        //   pageType
        // ),
        this.getSpecializationLinksByLocation(
          service,
          specialization,
          countryOrCity,
          pageType
        ),
        this.getListingLocationBasedLinks(
          service,
          specialization,
          countryOrCity,
          pageType
        ),
        this.getServiceBasedLinks(
          service,
          specialization,
          pageType,
          countryOrCity
        ),
        this.getRelatedSpecializationLocationLinks(
          specialization,
          service,
          countryOrCity,
          pageType,
          area
        ),
      ]);
      return {
        doctors: {
          data: result,
          meta: doctors.meta,
        },
        // ratings: {
        //   average_rating: Math.round(100 * (ratingsTotal / ratingsCount)) / 100,
        //   rating_count: ratingsCount,
        // },
        listing_type: pageType,
        title: this.getListingPageTitle(customPage, metaData),
        page_heading: this.getPageHeading(customPage, metaData),
        description: this.getListingPageDescription(
          customPage,
          metaData,
          pageType
        ),
        robots: this.robots(pageOptionsDto, customPage, doctors),
        canonical_url: getCanonicalUrl(xPublicUrl),
        top_content: customPage?.meta_data?.top_content || null,
        bottom_content: customPage?.meta_data?.bottom_content || null,
        lead_templates: await this.getListingLeadTemplates(customPage),
        content_sections: {
          heading: `More about ${service?.name || specialization?.name}`,
          sections: [],
        },
        breadcrumbs: await this.getBreadcrumbsOfListing(
          metaData,
          pageType,
          specializationOrService,
          countryOrCity,
          area
        ),
        lead_form_source: await this.getListingLeadFormSource(
          specialization,
          service,
          specializationOrService,
          countryOrCity,
          area,
          pageType
        ),
        custom_links: await this.getCustomListingLinks(customPage),
        related_faqs: await this.getListingFaqs(specializationOrService),
        related_questions: await this.getRelatedQuestions(
          specialization,
          service,
          specializationOrService
        ),
        related_cost_pages: await this.getRelatedCostPages(
          service,
          specialization,
          pageType,
          countryOrCity,
          specializationOrService
        ),
        internal_linkings: internalLinkings,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getSpecializationLinksByLocation(
    _service: GetServiceEntity,
    specialization: GetSpecEntity,
    countryOrCityId: number,
    pageType: string
  ) {
    try {
      enum location {
        COUNTRY = "COUNTRY",
        CITY = "CITY",
      }
      let locationType: location = location.COUNTRY;

      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      let city: GetCityEntity = null;
      let country: GetCountryEntity = null;

      if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
        ].includes(pageType)
      ) {
        locationType = location.COUNTRY;
        country = await this.countryRepo.getCountryById(countryOrCityId);
      } else if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          "DOCTOR_PROFILE",
        ].includes(pageType)
      ) {
        locationType = location.CITY;
        city = await this.cityRepo.getCityById(countryOrCityId);
      }

      const topSpecializations =
        locationType === location.CITY
          ? await this.cityRepo.getTopSpecializationsHavingDoctorsByCityId(
              city?.id
            )
          : await this.countryRepo.getTopSpecializationsHavingDoctorsByCountryId(
              country?.id
            );

      if (locationType === location.CITY) {
        topSpecializations.forEach((spec) => {
          if (spec && city && specialization?.id != spec?.id)
            result.links[
              `${spec.name} in ${city.name}`
            ] = `/${spec.slug}/${city.slug}`;
        });
      } else if (locationType === location.COUNTRY) {
        topSpecializations.forEach((spec) => {
          if (spec && country && specialization?.id != spec?.id)
            result.links[
              `${spec.name} in ${country.name}`
            ] = `/${spec.slug}/${country.slug}`;
        });
      }

      result.label = `Top ${
        Object.keys(result.links).length
      } Other Specializations in ${_.capitalize(locationType)}`;

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getListingLeadFormSource(
    specialization: GetSpecEntity,
    service: GetServiceEntity,
    specializationOrService: Slug,
    countryOrCity: number,
    area: GetAreaEntity,
    pageType: string
  ) {
    try {
      let slug = specializationOrService.slug;
      if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.CATEGORY_COUNTRY.valueOf(),
        ].includes(pageType)
      ) {
        const countrySlug = await this.slugRepo.getSlugOfCountry(countryOrCity);
        slug += "-" + countrySlug?.slug;
      }
      if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
        ].includes(pageType)
      ) {
        const citySlug = await this.slugRepo.getSlugOfCity(countryOrCity);
        slug += "-" + citySlug?.slug;
      }
      if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
        ].includes(pageType) &&
        area
      ) {
        const citySlug = await this.slugRepo.getSlugOfCity(countryOrCity);
        slug += "-" + area.slug;
        slug += "-" + citySlug?.slug;
      }
      if (specializationOrService.sluggable_type === "Specialization") {
        return {
          source: slug,
          specialization: {
            id: specializationOrService.sluggable_id,
            name: specialization?.adjective,
          },
        };
      }
      if (specializationOrService.sluggable_type === "Service") {
        return {
          source: slug,
          service: {
            id: specializationOrService.sluggable_id,
            name: service?.name,
          },
        };
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedCostPages(
    service: GetServiceEntity,
    _specialization: GetSpecEntity,
    pageType: string,
    countryOrCityId: number,
    specializationOrService: Slug
  ): Promise<{
    label: string;
    links: { [key: string]: string };
  }> {
    try {
      let result: {
        label: string;
        links: { [key: string]: string };
      } = {
        label: "Related Treatment Cost",
        links: {},
      };

      if (specializationOrService?.sluggable_id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}:${specializationOrService.sluggable_type}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE_ID}#${specializationOrService.sluggable_id}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCityId}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getRelatedCostPages.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getRelatedCostPages.name);

          let categories: GetCategoryEntity[] = [];

          if (
            [DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf()].includes(
              pageType
            )
          ) {
            // Do Nothing
          } else if (
            [DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf()].includes(pageType)
          ) {
            categories = await this.serviceRepo.getServiceOnlyParentCategories(
              service?.id
            );
          }
          const categoryId: number | undefined = categories?.[0]?.id;

          if (categoryId) {
            let service_ids: number[] = [];

            if (categoryId)
              service_ids = await this.categoryRepo.getServiceIdsByCategoryIds([
                categoryId,
              ]);

            const costPages = await getQueryManager()
              .createQueryBuilder(Cost, "cost")
              .select(["cost_page_id", "avg", "page.url", "service.name"])
              .where("cost.costable_id IN (:...service_ids)", { service_ids })
              .andWhere("costable_type = 'Service'")
              .andWhere(
                "location_type = 'City' and location_id = :countryOrCityId",
                { countryOrCityId }
              )
              .innerJoin(Page, "page", "page.id = cost.cost_page_id")
              .innerJoin(Service, "service", "service.id = cost.costable_id")
              .limit(10)
              .getRawMany();

            if (costPages.length > 2) {
              for (let i = 0; i < costPages.length; i++) {
                result.links[
                  `${costPages[i].service_name} - $${costPages[i].avg}`
                ] = costPages[i].page_url;
              }
            }
          }

          await redisClient.set(
            `${REDIS_KEYS.RELATED_COST_PAGES}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}:${specializationOrService.sluggable_type}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE_ID}#${specializationOrService.sluggable_id}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCityId}:${ASSISTED_KEYS.PAGE_TYPE}:${pageType}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (err: any) {
      throw err;
    }
  }

  async getServiceBasedLinks(
    service: GetServiceEntity,
    specialization: GetSpecEntity,
    pageType: string,
    countryOrCityId: number
  ): Promise<{ label: string; links: {} }> {
    try {
      let result: { label: string; links: {} } = {
        label: "",
        links: {},
      };

      let categories: GetCategoryEntity[] = [];

      enum location {
        CITY = "CITY",
        COUNTRY = "COUNTRY",
      }

      let locationType: location = location.CITY;

      if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
          "DOCTOR_PROFILE",
        ].includes(pageType)
      ) {
        locationType = location.CITY;
        categories = specialization?.id
          ? await this.specializationRepo.getSpecializationOnlyParentCategories(
              specialization.id
            )
          : await this.serviceRepo.getServiceOnlyParentCategories(service?.id);

        let categoryIds: number[] = [];
        if (categories && categories.length > 0) {
          //@ts-ignore
          categoryIds = _.without(
            categories.map((category) => {
              if (category) return category.id;
              return null;
            }),
            null
          );
        }
        const city = await this.cityRepo.getCityById(countryOrCityId);
        let serviceIds: number[] =
          await this.categoryRepo.getServiceIdsByCategoryIds(
            categoryIds,
            ENTITY.CITY
          );

        const services = await this.cityRepo.getServicesHavingDoctorsByCityId(
          city?.id,
          serviceIds
        );

        services.forEach((serviceObj) => {
          if (serviceObj && city && serviceObj.id != service?.id)
            result.links[
              `${serviceObj?.name} in ${city.name}`
            ] = `/${serviceObj.slug}/${city.slug}`;
        });
      } else if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
        ].includes(pageType)
      ) {
        locationType = location.COUNTRY;
        const country = await this.countryRepo.getCountryById(countryOrCityId);

        categories = specialization?.id
          ? await this.specializationRepo.getSpecializationOnlyParentCategories(
              specialization.id
            )
          : await this.serviceRepo.getServiceOnlyParentCategories(service?.id);

        let categoryIds: number[] = [];
        if (categories && categories.length > 0) {
          //@ts-ignore
          categoryIds = _.without(
            categories.map((category) => {
              if (category) return category.id;
              return null;
            }),
            null
          );
        }

        let serviceIds: number[] =
          await this.categoryRepo.getServiceIdsByCategoryIds(
            categoryIds,
            ENTITY.COUNTRY
          );
        serviceIds = serviceIds.filter((id: number) => id !== service?.id);

        const services =
          await this.countryRepo.getServicesHavingDoctorsByCountryId(
            country?.id,
            serviceIds
          );

        services.forEach((serviceObj) => {
          if (serviceObj && country && service?.id != serviceObj.id)
            result.links[
              `${serviceObj.name} in ${country.name}`
            ] = `/${serviceObj.slug}/${country.slug}`;
        });
      }

      result.label = `Top ${
        Object.keys(result.links).length
      } Related Service in ${_.capitalize(locationType)}`;

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorTextInfo(doctor) {
    try {
      const highlights: string[] = [];
      let requiredNumOHighlights: number = 3;
      doctor.membershipsObj = [...new Set(doctor.membershipsObj)];

      doctor.membershipsObj = _.uniqBy(
        doctor?.membershipsObj,
        (obj: { name: string }) => obj.name
      ).map((membership) => {
        return {
          name: membership.name,
        };
      });

      doctor.experience = _.uniqBy(
        doctor?.experience,
        (obj: {
          role: string;
          organization: string;
          started_at: string;
          ended_at: string;
        }) => obj.organization
      ).map((experience) => {
        return {
          role: experience.role,
          organization: experience.organization,
          started_at: experience.started_at,
          ended_at: experience.ended_at,
        };
      });

      doctor.awards = _.uniqBy(
        doctor?.awards,
        (obj: { name: string; year: string }) => obj.name
      ).map((award) => {
        return {
          name: award.name,
          year: award.year,
        };
      });

      for (let index = 0; index < doctor?.awards.length; index++) {
        const award = doctor?.awards[index];
        if (highlights.length < requiredNumOHighlights && award.name) {
          let awardText: string = award?.name + ".";
          if (award.year) {
            const year = await this.convertYearToNumber(award.year);
            awardText = award.name + " in " + year + ".";
          }
          highlights.push(awardText);

          doctor?.experience?.forEach(
            (experience: { role: string; organization: string }) => {
              if (
                highlights.length < requiredNumOHighlights &&
                experience?.role &&
                experience?.organization
              ) {
                const experienceText: string =
                  experience.role + " at " + experience.organization + ".";
                highlights.push(experienceText);

                doctor?.membershipsObj?.forEach(
                  (membership: { name: string }) => {
                    if (
                      highlights.length < requiredNumOHighlights &&
                      membership?.name
                    ) {
                      const membershipText: string =
                        "Member of " + membership.name + ".";
                      highlights.push(membershipText);
                    }
                  }
                );
              }
            }
          );
        }
      }

      return highlights.length > 0 ? highlights : null;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedQuestions(
    specialization: GetSpecEntity,
    service: GetServiceEntity,
    specializationOrService: Slug
  ): Promise<{
    label: string;
    questions_count: number;
    hub_page_link: string;
    hub_page_links: {};
    questions: {}[];
  }> {
    try {
      let result = {
        label: `Questions & Answers on ${
          '"' +
          (specialization?.name ? specialization?.name : service?.name) +
          '"'
        }`,
        questions_count: 0,
        hub_page_link: `/questions/`,
        hub_page_links: {},
        questions: [],
      };

      if (specializationOrService?.sluggable_id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService.sluggable_type}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE_ID}#${specializationOrService.sluggable_id}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getRelatedQuestions.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getRelatedQuestions.name);

          let questionsLength: number = 0;

          let categories: GetCategoryEntity[] = [];

          if (specializationOrService.sluggable_type === "Specialization") {
            categories =
              await this.specializationRepo.getSpecializationOnlyParentCategories(
                specializationOrService.sluggable_id
              );
          } else if (specializationOrService.sluggable_type === "Service") {
            categories = await this.serviceRepo.getServiceOnlyParentCategories(
              specializationOrService.sluggable_id
            );
          }

          if (categories?.[0]) {
            const categorySlug = categories?.[0]?.slug;
            let questions = await this.categoryRepo.getCategoryRelatedQuestions(
              categories?.[0]?.id
            );

            questionsLength = questions?.length || 0;
            questions = questions?.slice(0, 5);

            let questionsArray: any = [];

            questions?.forEach((question) => {
              questionsArray.push({
                body: question.body,
                slug: question.slug,
                meta_text:
                  question?.patient_age && question.patient_gender
                    ? `${question?.patient_gender} | ${question?.patient_age}`
                    : null,
                updated_at: this.getLastEditAttribute(question.updated_at),

                top_answer: {
                  body: question.answer_body,
                  author: {
                    author_type: question.answer_author_type,
                    full_name: `${question?.title_name} ${question?.first_name} ${question?.last_name}`,
                    display_picture: {
                      url: getImageUrl(
                        question?.media_name,
                        "doctor_profile_desktop"
                      ),
                      alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
                    },
                    slug: question.docSlug,
                    url: `/doctor/${question.docSlug}`,
                  },
                },
              });
            });

            const childCategories = await this.categoryRepo.getChildCategories(
              categories?.[0]?.id
            );

            const parentCategory = await this.categoryRepo.getParentCategory(
              categories?.[0]?.id
            );

            let hubPageLinks: any = {};

            if (childCategories) {
              childCategories.forEach((child) => {
                hubPageLinks[child.name] = `/questions/${child.slug}`;
              });
            }

            if (parentCategory) {
              hubPageLinks[
                parentCategory.name
              ] = `/questions/${parentCategory.slug}`;
            }

            hubPageLinks[categories?.[0]?.name] = `/questions/${categorySlug}`;

            result.label = `Questions & Answers on ${
              '"' +
              (specialization?.name ? specialization?.name : service?.name) +
              '"'
            } (${questionsLength})`;
            result.questions_count = questionsLength;
            result.questions = questionsArray;
            result.hub_page_link = `/questions/${categories?.[0]?.slug || ""}`;
            result.hub_page_links = hubPageLinks;

            await redisClient.set(
              `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService.sluggable_type}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE_ID}#${specializationOrService.sluggable_id}`,
              JSON.stringify(result),
              {
                EX: EXPIRY.SEVEN_DAYS,
              }
            );
          }
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  getLastEditAttribute(updated_at: string) {
    try {
      const date = new Date(updated_at);

      const monthNames = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "June",
        "July",
        "Aug",
        "Sept",
        "Oct",
        "Nov",
        "Dec",
      ];

      if (date?.getDate?.() === 1)
        return `${date?.getDate()}st ${monthNames[date?.getMonth?.()]}'${
          date?.getFullYear() % 100
        }`;
      else if (date?.getDate?.() === 2)
        return `${date?.getDate?.()}nd ${monthNames[date?.getMonth?.()]}'${
          date?.getFullYear?.() % 100
        }`;
      else if (date?.getDate?.() === 3)
        return `${date?.getDate()}rd ${monthNames[date?.getMonth?.()]}'${
          date?.getFullYear() % 100
        }`;
      else
        return `${date?.getDate?.()}th ${monthNames[date?.getMonth?.()]}'${
          date?.getFullYear?.() % 100
        }`;
    } catch (error) {
      throw error;
    }
  }

  async getListingFaqs(specializationOrService: Slug) {
    try {
      let result: { label: string; data: {}[] } = {
        label: "Frequently Asked Questions",
        data: [],
      };

      if (specializationOrService?.sluggable_type) {
        const redisKey = `${REDIS_KEYS.DOCTOR_LISTING_FAQ}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService.sluggable_type}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE_ID}#${specializationOrService.sluggable_id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getListingFaqs.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getListingFaqs.name);
          if (
            specializationOrService?.sluggable_type ===
            _.capitalize(ENTITY.SPECIALIZATION)
          ) {
            result.data =
              await this.specializationRepo.getFaqsBySpecilizationId(
                specializationOrService.sluggable_id
              );
          } else if (
            specializationOrService?.sluggable_type ===
            _.capitalize(ENTITY.SERVICE)
          ) {
            result.data = await this.serviceRepo.getFaqsByServiceId(
              specializationOrService.sluggable_id
            );
          }

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  // async getNearbyAreaLinks(
  //   metaData: MetaData,
  //   service: GetServiceEntity,
  //   specialization: GetSpecEntity,
  //   area: GetAreaEntity,
  //   pageType: string
  // ): Promise<{
  //   label: string;
  //   links: { [key: string]: string };
  // }> {
  //   try {
  //     let result: {
  //       label: string;
  //       links: { [key: string]: string };
  //     } = {
  //       label: "",
  //       links: {},
  //     };

  //     const redisKey = `${REDIS_KEYS.NEARBY_AREA_LINKS}:${ASSISTED_KEYS.DOCTOR_LISTING}`;
  //     const cacheResults = await redisClient.get(redisKey);

  //     if (cacheResults) {
  //       logCacheHit(ENTITY.DOCTOR, this.getNearbyAreaLinks.name);

  //       return sendRedisResponse(cacheResults);
  //     } else {
  //       logCacheMiss(ENTITY.DOCTOR, this.getNearbyAreaLinks.name);

  //       let serviceOrSpec: ENTITY = ENTITY.SERVICE;

  //       if (
  //         [
  //           DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
  //           DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
  //         ].includes(pageType)
  //       ) {
  //         serviceOrSpec = ENTITY.SERVICE;

  //         let nearByAreas =
  //           await this.areaRepo.getNearByAreasHavingDoctorsByAreaId(
  //             area?.id,
  //             service?.id
  //           );

  //         nearByAreas.forEach(async (area: GetAreaEntity) => {
  //           if (area?.id) {
  //             const city = await this.cityRepo.getCityByAreaId(area.id);

  //             if (city?.id && service?.id) {
  //               result.links[
  //                 `${metaData.type_text} in ${area.name}`
  //               ] = `/${service.slug}/${city.slug}/${area.slug}`;
  //             }
  //           }
  //         });
  //       }

  //       if (
  //         [
  //           DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
  //           DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
  //         ].includes(pageType)
  //       ) {
  //         serviceOrSpec = ENTITY.SPECIALIZATION;

  //         let nearByAreas =
  //           await this.areaRepo.getNearByAreasHavingDoctorsByAreaId(
  //             area?.id,
  //             null,
  //             specialization?.id
  //           );

  //         nearByAreas.forEach(async (area: GetAreaEntity) => {
  //           if (area?.id) {
  //             const city = await this.cityRepo.getCityByAreaId(area.id);

  //             if (city?.id && specialization?.id) {
  //               result.links[
  //                 `${metaData.type_text} in ${area.name}`
  //               ] = `/${specialization.slug}/${city.slug}/${area.slug}`;
  //             }
  //           }
  //         });
  //       }

  //       result.label = `Top ${
  //         Object.keys(result.links).length
  //       } Nearby ${_.capitalize(serviceOrSpec)} in Areas`;

  //       await redisClient.set(redisKey, JSON.stringify(result), {
  //         EX: EXPIRY.SEVEN_DAYS,
  //       });
  //     }

  //     return result;
  //   } catch (error: any) {
  //     throw error;
  //   }
  // }

  async getListingLocationBasedLinks(
    service: GetServiceEntity,
    specialization: GetSpecEntity,
    cityOrCountryId: number,
    pageType: string
  ) {
    try {
      let result: {
        label: string;
        links: { [key: string]: string };
      } = {
        label: "",
        links: {},
      };

      if (cityOrCountryId) {
        let redisKey = `${REDIS_KEYS.DOCTOR_LISTING_LOCATION_BASED_LINKS}:${ASSISTED_KEYS.CITY_STATE_OR_COUNTRY}#${cityOrCountryId}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;

        if (specialization?.id) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specialization.id}`;
        } else if (service?.id) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_ID}#${service.id}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getListingLocationBasedLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getListingLocationBasedLinks.name);

          let topCities: GetCityEntity[] = [];

          if (
            [DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf()].includes(
              pageType
            )
          ) {
            topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                cityOrCountryId,
                null,
                specialization?.id
              );
          } else if (
            [DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf()].includes(pageType)
          ) {
            topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                cityOrCountryId,
                service?.id
              );
          } else if (
            [
              // DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
            ].includes(pageType)
          ) {
            const country = await this.cityRepo.getCountryByCityId(
              cityOrCountryId
            );

            topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                country?.id,
                null,
                specialization?.id
              );
          } else if (
            [
              // DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
            ].includes(pageType)
          ) {
            const country = await this.cityRepo.getCountryByCityId(
              cityOrCountryId
            );

            topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                country?.id,
                service?.id
              );
          }

          topCities.forEach((city) => {
            if (city?.id && city.id != cityOrCountryId) {
              if (service?.id) {
                result.links[
                  `${service.name} in ${city.name}`
                ] = `/${service.slug}/${city.slug}`;
              } else if (specialization?.id) {
                result.links[
                  `${specialization.name} in ${city.name}`
                ] = `/${specialization.slug}/${city.slug}`;
              }
            }
          });

          result.label = `Top ${Object.keys(result.links).length} Other Cities`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getCustomListingLinks(
    customPage: Page
  ): Promise<{ label: string; links: LooseObject }> {
    try {
      let result: { label: string; links: LooseObject } = {
        label: customPage?.meta_data["side_links"]["label"] || "Relevant Links",
        links: {},
      };

      if (customPage?.id) {
        const redisKey = `${REDIS_KEYS.CUSTOM_LISTING_LINKS}:${ASSISTED_KEYS.PAGE_ID}#${customPage.id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getCustomListingLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getCustomListingLinks.name);

          if (customPage?.meta_data["side_links"]) {
            for (let value in customPage.meta_data?.["side_links"]?.["links"]) {
              result.links[
                customPage.meta_data?.["side_links"]?.["links"][value]
              ] = value;
            }
          }

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getBreadcrumbsOfListing(
    metaData: MetaData,
    pageType: string,
    specializationOrServiceSlug: Slug,
    countryOrCityId: number,
    area: GetAreaEntity
  ): Promise<{
    [key: string]: string;
  }> {
    try {
      let breadcrumbs: {
        [key: string]: string;
      } = { Home: "/" };

      const baseSlug: string = specializationOrServiceSlug?.slug;

      if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
        ].includes(pageType)
      ) {
        const country: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.countryRepo.getCountryById(countryOrCityId);

        if (country?.id)
          breadcrumbs[metaData.type_text] = `/${baseSlug}/${country?.slug}`;
      } else if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
        ].includes(pageType)
      ) {
        const city: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.cityRepo.getCityById(countryOrCityId);

        if (city?.id)
          breadcrumbs[`${metaData.city}`] = `/${baseSlug}/${city?.slug}`;
      } else if (
        [
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
        ].includes(pageType)
      ) {
        const city: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.cityRepo.getCityById(countryOrCityId);

        if (city?.id && area?.id) {
          breadcrumbs[`${metaData.city}`] = `/${baseSlug}/${city.slug}`;
          breadcrumbs[
            `${metaData.area}`
          ] = `/${baseSlug}/${city.slug}/${area.slug}`;
        }
      }

      return breadcrumbs;
    } catch (error: any) {
      throw error;
    }
  }

  async getListingLeadTemplates(
    customPage: Page
  ): Promise<{ order: number[]; data: {}[] } | null> {
    try {
      let result: { order: number[]; data: {}[] } | null = null;

      if (customPage?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.CUSTOM_PAGE_ID}#${customPage.id}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getListingLeadTemplates.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getListingLeadTemplates.name);

          const leadTemplateIds = customPage?.meta_data?.lead_forms || [];
          const leadTemplates = await this.leadRepository.getLeadTemplates(
            leadTemplateIds
          );

          result = { order: leadTemplateIds, data: leadTemplates };

          await redisClient.set(
            `${REDIS_KEYS.LEAD_TEMPLATES}:${ASSISTED_KEYS.CUSTOM_PAGE_ID}#${customPage.id}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.FOURTEEN_DAYS,
            }
          );

          return result;
        }
      }

      return null;
    } catch (error: any) {
      throw error;
    }
  }

  getPageHeading(customPage: Page, metaData: MetaData): string {
    try {
      if (customPage?.meta_data?.page_heading) {
        return customPage?.meta_data?.page_heading;
      } else {
        let typeText = metaData.type_text;

        return `10 Best ${typeText} in ${
          metaData.geo_text ? metaData.geo_text : "& Nearby"
        } - Near Me ${new Date().getFullYear()}`;
      }
    } catch (error: any) {
      throw error;
    }
  }

  robots(
    pageOptionsDto: PageOptionsDto,
    customPage: Page,
    doctors: { data: {}[] }
  ): string {
    if (process.env.NODE_ENV !== "production") {
      return "nofollow, noindex";
    }

    if (customPage?.meta_data?.robots) {
      return customPage.meta_data.robots;
    }

    if (doctors?.data?.length < 4 && pageOptionsDto.page === 1) {
      return "nofollow, noindex";
    }

    return "follow, index";
  }

  getListingPageDescription(
    customPage: Page,
    metaData: MetaData,
    pageType: string
  ): string {
    try {
      if (customPage?.description) {
        return customPage.description;
      }

      const { type_text, geo_text } = metaData;

      if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
        ].includes(pageType)
      ) {
        return `Find the best ${type_text} in ${geo_text} & make an appointment online instantly! View consultation cost & address of specialist in ${geo_text} & Nearby.`;
      }

      return `Find the best ${type_text} in ${geo_text} & make an appointment online instantly! View consultation cost & address of specialist in ${geo_text}.`;
    } catch (error: any) {
      throw error;
    }
  }

  getListingPageTitle(customPage: Page, metaData: MetaData) {
    if (customPage && customPage.title) {
      return customPage.title;
    }
    return `10 Best ${metaData.type_text} in ${
      metaData.geo_text ? metaData.geo_text : "& Nearby"
    } - Near Me ${new Date().getFullYear()} | ClinicSpots`;
  }

  async setMetaData({
    specialization,
    service,
    metaData,
    specializationOrService,
    countryOrCityId,
    area,
    pageType,
  }: {
    specialization: GetSpecEntity;
    service: GetServiceEntity;
    metaData: MetaData;
    specializationOrService: Slug;
    countryOrCityId: number;
    area: GetAreaEntity;
    pageType: string;
  }) {
    try {
      if (specializationOrService) {
        if (
          specializationOrService.sluggable_type ===
            _.capitalize(ENTITY.SPECIALIZATION) &&
          specialization
        ) {
          metaData.specialization = specialization.name;
          metaData.type_text = `${specialization.name}s`;
        }

        if (
          specializationOrService.sluggable_type ===
            _.capitalize(ENTITY.SERVICE) &&
          service
        ) {
          metaData.service = service.name;
          metaData.type_text = `${service.name} doctors`;
        }
      }

      if (area) {
        const city = await this.cityRepo.getCityById(countryOrCityId);

        if (city) {
          const areaObj = await this.areaRepo.getAreaById(area.id);
          metaData.city = city?.name;
          if (areaObj) {
            metaData.geo_text = `${areaObj.name}, ${city?.name}`;
            metaData.area = areaObj.name;
          }
        }
      }

      if (
        countryOrCityId &&
        ["specialization_country", "service_country"].includes(pageType)
      ) {
        const country: { id: number; name: string; slug: string } | null =
          await this.countryRepo.getCountryById(countryOrCityId);

        if (country) {
          metaData.geo_text = country.name;
          metaData.country = country.name;
        }
      }

      if (
        countryOrCityId &&
        ["specialization_city", "service_city"].includes(pageType)
      ) {
        const city: { id: number; name: string; slug: string } | null =
          await this.cityRepo.getCityById(countryOrCityId);

        if (city) {
          metaData.geo_text = city?.name;
          metaData.city = city?.name;
        }
      }

      return metaData;
    } catch (error: any) {
      throw error;
    }
  }

  async fetchDoctorServices(doctorId: number): Promise<string[]> {
    try {
      const services: GetServiceEntity[] =
        await this.doctorRepo.getDoctorServices(doctorId);

      let result: string[] = [];

      if (services) {
        services.forEach((service) => {
          if (service?.name) result.push(service.name);
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async fetchDoctorSpecializations(doctorId: number): Promise<string[]> {
    try {
      const specializations: GetSpecEntity[] =
        await this.doctorRepo.getDoctorSpecializations(doctorId);

      let result: string[] = [];

      if (specializations)
        specializations.forEach((specialization) => {
          if (specialization?.name) result.push(specialization.name);
        });

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorBioById(doctorId: number): Promise<string[] | undefined> {
    try {
      if (doctorId) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.DOCTOR_BIO}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`
        );
        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorBioById.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorBioById.name);

          const doctor = await getQueryManager()
            .createQueryBuilder(Doctor, "doctor")
            .select([
              "doctor.title_name AS title_name",
              "doctor.first_name AS first_name",
              "doctor.middle_name AS middle_name",
              "doctor.last_name AS last_name",
              "doctor.gender AS gender",
              "slug.slug AS slug",
              "facilitySlug.slug AS facilitySlug",
              "doctor.bio AS bio",
              "doctor.autogenerated_bio AS autogenerated_bio",
              "doctor.city_id AS city_id",
              "doctor.promotion AS promotion",
              "doctor.start_year AS start_year",
              "city.name AS city_name",
              "JSON_ARRAYAGG(doctorMembership.name)as memberships",
              "COALESCE(JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year)))as awards",
              "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
              "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
              "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
              "JSON_ARRAYAGG(JSON_OBJECT( 'facility_name', facility.name, 'facility_slug', facilitySlug.slug, 'area', facilityArea.name, 'city', facilityCity.name, 'area_slug', areaSlug.slug, 'city_slug', citySlug.slug)) AS visits",
            ])
            .where("doctor.id = :id", { id: doctorId })
            .leftJoin("doctor.doctor_education", "docEducation")
            .leftJoin("doctor.doctor_experience", "doctorExperience")
            .leftJoin("doctor.doctor_membership", "doctorMembership")
            .leftJoin("doctor.doctor_award", "docAward")
            .leftJoin("doctor.doctor_registration", "docRegistration")
            .leftJoin("doctor.city", "city")
            .leftJoin("doctor.doctor_visits", "docVisits")
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = :doctorId AND slug.sluggable_type = 'Doctor'",
              { doctorId }
            )
            .leftJoin("docVisits.facility", "facility")
            .leftJoin("facility.city", "facilityCity")
            .leftJoin(
              "facilityCity.slug",
              "citySlug",
              "citySlug.sluggable_type = 'City'"
            )

            .leftJoin("facility.area", "facilityArea")
            .leftJoin(
              "facilityArea.slug",
              "areaSlug",
              "areaSlug.sluggable_type = 'Area'"
            )
            .leftJoin(
              "facility.slug",
              "facilitySlug",
              "facilitySlug.sluggable_type = 'Facility' "
            )
            .getRawOne();

          doctor.specializations =
            await this.doctorRepo.getDoctorSpecializations(doctor?.id);

          doctor.memberships = [...new Set(doctor.memberships)];

          doctor.awards = _.uniqBy(
            doctor?.awards,
            (obj: { name: string; year: string }) => obj.name
          ).map((award) => {
            return {
              name: award.name,
              year: award.year,
            };
          });

          doctor.registrations = _.uniqBy(
            doctor?.registrations,
            (obj: {
              council_name: string;
              year_registered: string;
              registration_number: string;
            }) => obj.registration_number
          ).map((registration) => {
            return {
              council_name: registration.council_name,
              year_registered: registration.year_registered,
              registration_number: registration.registration_number,
            };
          });

          doctor.educations = _.uniqBy(
            doctor?.educations,
            (obj: {
              field_of_study: string;
              course: string;
              college: string;
              graduation_year: string;
            }) => obj.course
          ).map((education) => {
            return {
              field_of_study: education.field_of_study,
              course: education.course,
              college: education.college,
              graduation_year: education.graduation_year,
            };
          });

          doctor.experience = _.uniqBy(
            doctor?.experience,
            (obj: {
              role: string;
              organization: string;
              started_at: string;
              ended_at: string;
            }) => obj.organization
          ).map((experience) => {
            return {
              role: experience.role,
              organization: experience.organization,
              started_at: experience.started_at,
              ended_at: experience.ended_at,
            };
          });

          doctor.visits = _.uniqBy(
            doctor?.visits,
            (obj: {
              facility_name: string;
              facility_slug: string;
              area: string;
              area_slug: string;
              city: string;
              city_slug: string;
            }) => obj.facility_name
          ).map((facility) => {
            return {
              facility_name: facility.facility_name,
              facility_slug: facility.facility_slug,
              area_name: facility.area,
              area_slug: facility.area_slug,
              city_name: facility.city,
              city_slug: facility.city_slug,
            };
          });

          const awards_data = await this.stringifyArray(
            doctor?.awards,
            "awards"
          );
          const education_data = await this.stringifyArray(
            doctor?.educations,
            "education"
          );
          const specialization_data = await this.stringifyArray(
            doctor?.specializations,
            "specialization"
          );
          const facilities_data = await this.stringifyArray(
            doctor?.visits,
            "facilities"
          );
          const membership_data = await this.stringifyArray(
            doctor?.memberships,
            "memberships"
          );

          const obj: any = {
            fullName: `${doctor?.title_name} ${doctor?.first_name}${
              doctor?.middle_name ? " " + doctor?.middle_name : ""
            } ${doctor?.last_name}`,
            he_she: doctor?.gender === "Female" ? "She" : "He",
            he_she_lower: doctor?.gender === "Female" ? "she" : "he",
            his_her: doctor?.gender === "Female" ? "her" : "his",
            his_her_upper: doctor?.gender === "Female" ? "Her" : "His",
            total_exp: `${new Date().getFullYear() - doctor?.start_year} ${
              new Date().getFullYear() - doctor?.start_year === 1
                ? "year"
                : "years"
            }`,
            city: doctor.city_name ? doctor.city_name : "",
            website: doctor?.website,
            awards_data: awards_data,
            education_data: education_data,
            specialization_data:
              specialization_data.length > 0 ? specialization_data : "doctor",
            facilities_data: facilities_data,
            membership_data: membership_data,
          };

          const Modules = {
            CS_Template_1: {
              intro: `${obj?.fullName} is a renowned ${obj?.specialization_data} in ${obj?.city}.`,
              awards: ` ${obj?.he_she} has been awarded ${obj?.awards_data}.`,
              education: ` ${obj?.he_she} has completed ${obj?.his_her} ${obj?.education_data}.`,
              experience: ` ${obj?.he_she} has ${obj?.total_exp} of experience in medical field.`,
              facilities: ` ${obj?.he_she} currently practices at ${obj?.facilities_data}.`,
              memberships: ` ${obj?.he_she} is a prominent member of ${obj?.membership_data}.`,
            },
            CS_Template_2: {
              intro: `${obj?.fullName} is a highly skilled ${obj?.specialization_data} in ${obj?.city}.`,
              awards: ` For ${obj?.his_her} contribution in the medical field ${obj?.he_she_lower} has been awarded ${obj?.awards_data}.`,
              education: ` ${obj?.he_she} has done ${obj?.his_her} ${obj?.education_data}.`,
              experience: ` ${obj?.he_she} holds an experience of ${obj?.total_exp} in medical field.`,
              facilities: ` ${obj?.he_she} currently consults at ${obj?.facilities_data}.`,
              memberships: ` ${obj?.he_she} is a honorable member of ${obj?.membership_data}.`,
            },
            CS_Template_3: {
              intro: `${obj?.fullName} is a reputed ${obj?.specialization_data} in ${obj?.city} with over ${obj?.total_exp} of experience.`,
              awards: ` ${obj?.he_she} has been bestowed with ${obj?.awards_data}.`,
              education: ` ${obj?.he_she} has pursued ${obj?.his_her} ${obj?.education_data}.`,
              experience: ``,
              facilities: ` ${obj?.he_she} currently practices at ${obj?.facilities_data}.`,
              memberships: ` ${obj?.he_she} holds membership of ${obj?.membership_data}.`,
            },
            CS_Template_4: {
              intro: `${obj?.fullName} is one of the most esteemed ${obj?.specialization_data} in ${obj?.city}.`,
              awards: ` ${obj?.he_she} has been been honored with ${obj?.awards_data}.`,
              education: ` ${obj?.he_she} has completed ${obj?.his_her} ${obj?.education_data}.`,
              experience: `${obj?.he_she} holds an experience of ${obj?.total_exp} in medical field.`,
              facilities: ` ${obj?.he_she} carries ${obj?.his_her} medicinal practice at ${obj?.facilities_data}.`,
              memberships: ` ${obj?.he_she} is a respected member of ${obj?.membership_data}.`,
            },
          };
          let bio = [];
          const bioAttribute = Modules[doctor.bio];

          bio = bioAttribute?.intro
            ? bioAttribute.intro
            : "" +
              (awards_data ? bioAttribute?.awards : "") +
              (education_data ? bioAttribute?.education : "") +
              (facilities_data ? bioAttribute?.facilities : "") +
              (membership_data ? bioAttribute?.memberships : "");

          await redisClient.set(
            `${REDIS_KEYS.DOCTOR_BIO}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`,
            JSON.stringify(bio),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );

          return bio;
        }
      }

      return;
    } catch (error) {
      throw error;
    }
  }

  async stringifyArray(array: any, type: string) {
    try {
      if (!array) {
        return "";
      }

      const arr: any = [];
      let year: string;
      for (const value of array) {
        switch (type) {
          case "awards":
            const AWD = value?.name?.split(" ");
            const lastWord = AWD
              ? AWD[AWD?.length - 1].indexOf("award") > -1
                ? ""
                : " award"
              : "";

            year = await this.convertYearToNumber(value?.year);

            if (value?.name)
              arr.push(
                `${value?.name?.charAt(0).toUpperCase()}${value?.name?.slice(
                  1
                )} - ${year}${lastWord}`
              );
            break;

          case "education":
            if (value?.course && value?.college && value?.graduation_year) {
              year = await this.convertYearToNumber(value?.graduation_year);
              arr.push(
                `${value?.course
                  ?.charAt(0)
                  .toUpperCase()}${value?.course?.slice(1)} from ${
                  value?.college
                } in ${year}`
              );
            }
            break;

          case "specialization":
            if (value?.adjective)
              arr.push(
                value?.adjective?.charAt(0).toUpperCase() +
                  value?.adjective?.slice(1)
              );
            break;

          case "facilities":
            if (value?.area_name) {
              arr.push(
                `${value?.facility_name
                  .charAt(0)
                  .toUpperCase()}${value?.facility_name.slice(1)} in ${
                  value?.area_name?.charAt(0).toUpperCase() +
                  value?.area_name?.slice(1)
                }(${
                  value?.city_name?.charAt(0).toUpperCase() +
                  value?.city_name?.slice(1)
                })`
              );
            } else {
              arr.push(
                value?.facility_name?.charAt(0).toUpperCase() +
                  value?.facility_name?.slice(1)
              );
            }
            break;

          case "memberships":
            if (value?.name)
              arr.push(value?.charAt(0).toUpperCase() + value?.slice(1));
            break;
        }
      }

      if (arr.length > 2) {
        let str = arr.join(", ");
        str = this.strLReplace(", ", " and ", arr);
        return str;
      } else {
        return arr.join(" and ");
      }
    } catch (error) {
      throw error;
    }
  }

  async convertYearToNumber(year: string) {
    if (year) {
      const base64Year = year?.toString().substring(14);
      const numberYear = Buffer.from(base64Year, "base64").toString("ascii");
      return numberYear;
    } else {
      return "";
    }
  }

  strLReplace(search: string, replace: string, subject: string): string {
    const pos = subject.lastIndexOf(search);
    if (pos !== -1) {
      subject =
        subject.substring(0, pos) +
        replace +
        subject.substring(pos + search.length);
    }
    return subject;
  }

  async getFacilitiesVisited(
    docId: number,
    facilities: { [key: string]: any }[]
  ) {
    try {
      if (docId && facilities) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.DOCTOR_FACILITES_VISITS}:${ASSISTED_KEYS.DOCTOR_ID}#${docId}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getFacilitiesVisited.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getFacilitiesVisited.name);
        }

        const result = facilities.map(async (facility) => {
          const area = await this.areaRepo.getAreaById(facility?.area_id);
          return {
            id: facility.id,
            name: facility.name,
            slug: facility.slug,
            url:
              facility.type && facility.slug && facility.status_id === 1
                ? `/${_.lowerCase(facility.type)}/${facility.slug}`
                : null,
            fee: facility.fee,
            map_link:
              facility?.latitude && facility?.longitude
                ? `https://www.google.com/maps?sadd=My+Location&dadd=${facility?.latitude},${facility?.longitude}`
                : null,
            city: {
              name: facility.city_name,
              slug: (await this.cityRepo.getCityById(facility.city_id))?.slug,
            },
            area: {
              name: area?.name,
              slug: area?.slug,
            },
            on_call: facility.on_call,
            availability:
              this.getAvailabilityAttribute(facility?.visiting_hours) || null,
          };
        });
        return await Promise.all(result);
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorBySlug(page: Page, xPublicUrl: string, doctorSlug: string) {
    try {
      let customPage: Page = page;
      const doctor = await this.doctorRepo.getDoctorBySlug(doctorSlug);

      if (!doctor?.id) {
        throw new NotFound("Doctor not found or published");
      }

      doctor.memberships = [...new Set(doctor.memberships)];
      doctor.emails = [...new Set(doctor.emails)];
      doctor.phones = [...new Set(doctor.phones)];
      doctor.facilitySlug = [...new Set(doctor.facilitySlug)];

      doctor.awards = _.uniqBy(
        doctor?.awards,
        (obj: { name: string; year: string }) => obj.name
      );
      for (const award of doctor?.awards) {
        award.year = award?.year
          ? await this.convertYearToNumber(award?.year)
          : null;
      }

      doctor.registrations = _.uniqBy(
        doctor?.registrations,
        (obj: {
          council_name: string;
          year_registered: string;
          registration_number: string;
        }) => obj.registration_number
      );

      for (const registration of doctor?.registrations) {
        registration.year_registered = registration?.year_registered
          ? await this.convertYearToNumber(registration?.year_registered)
          : null;
      }

      doctor.educations = _.uniqBy(
        doctor?.educations,
        (obj: {
          field_of_study: string;
          course: string;
          college: string;
          graduation_year: string;
        }) => obj.course
      );

      for (const education of doctor?.educations) {
        education.graduation_year = education?.graduation_year
          ? await this.convertYearToNumber(education?.graduation_year)
          : null;
      }

      doctor.experience = _.uniqBy(
        doctor?.experience,
        (obj: {
          role: string;
          organization: string;
          started_at: string;
          ended_at: string;
        }) => obj.organization
      );

      for (const experience of doctor?.experience) {
        experience.started_at = experience?.started_at
          ? await this.convertYearToNumber(experience?.started_at)
          : null;
        experience.ended_at = experience?.ended_at
          ? await this.convertYearToNumber(experience?.ended_at)
          : null;
      }

      const specializations = await this.doctorRepo.getDoctorSpecializations(
        doctor?.id
      );

      const services = await this.doctorRepo.getDoctorServices(doctor?.id);

      const serializedDoctor: any = {
        id: doctor?.id,
        full_name: doctor?.middle_name
          ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
          : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
        slug: doctorSlug,
        url: `/doctor/${doctorSlug}`,
        gender: doctor?.gender,
        bio:
          doctor.autogenerated_bio === 0
            ? doctor.bio
            : await this.getDoctorBioById(doctor.id),
        info: doctor?.info ? doctor?.info : null,
        promotion: Boolean(doctor?.promotion),
        website: doctor?.website,
        display_picture: doctor?.media
          ? {
              url: getImageUrl(doctor.media, "doctor_profile_desktop"),
              alt_text: `${doctor.first_name}'s logo`,
            }
          : {},
        calling_number: doctor?.phones[0] || null,
        emails: doctor?.emails[0] || null,
        phones: doctor?.phones[0] || null,
        answers: await this.getAnswersOfDoctor(doctor?.id, 10),
        memberships: doctor?.memberships[0] ? doctor?.memberships : [],
        awards: doctor?.awards[0]?.name ? doctor?.awards : [],
        registrations: doctor?.registrations[0]?.registration_number
          ? doctor?.registrations
          : [],
        citations: await this.getDoctorCitations(doctor?.id),
        city: {
          id: doctor?.city_id,
          name: doctor?.city_name,
          slug: doctor?.city_slug,
        },
        educations: doctor?.educations[0]?.course ? doctor?.educations : [],
        experience: this.getDoctorExperience(doctor?.start_year),
        experiences: doctor?.experience[0]?.role ? doctor?.experience : [],
        specializations,
        services,
        blogs_reviewed: await this.getBlogsReviewedByDoctor(doctor?.id),
        ratings: await this.getDoctorRatings(doctor?.id, doctor?.promotion),
      };

      const docFacilities = await this.getDoctorFacilities(
        doctor?.facilitySlug,
        serializedDoctor.id
      );
      const doctorAutomatedFaqs = await this.getAutomatedFaqs(
        serializedDoctor,
        docFacilities
      );

      const internalLinkings = await Promise.all([
        this.getRelatedSpecializationLocationLinks(
          serializedDoctor.specializations?.[0],
          null,
          doctor?.city_id,
          "DOCTOR_PROFILE_AREA",
          null
        ),
        this.getRelatedSpecializationLocationLinks(
          serializedDoctor.specializations?.[0],
          serializedDoctor.services?.[0],
          doctor?.city_id,
          "DOCTOR_PROFILE_CITY",
          null
        ),
        this.getServiceBasedLinks(
          serializedDoctor.services?.[0],
          serializedDoctor.specializations?.[0],
          "DOCTOR_PROFILE",
          doctor?.city_id
        ),
        this.getSpecializationLinksByLocation(
          null,
          serializedDoctor.specializations?.[0],
          doctor?.city_id,
          "DOCTOR_PROFILE"
        ),
      ]);

      return {
        doctor: serializedDoctor,
        facilities: docFacilities,
        title: this.getProfileTitle(customPage, serializedDoctor),
        description: this.getPageDescription(
          customPage,
          serializedDoctor,
          docFacilities?.[0]?.name
        ),
        canonical_url: getCanonicalUrl(xPublicUrl),
        lead_form_source: this.getLeadFormSource(serializedDoctor),
        keyword: customPage?.meta_data?.keywords
          ? customPage.meta_data.keywords.join()
          : "",
        contact_number: doctor?.promotion ? doctor?.phone : "+91-8451897419",
        breadcrumbs: this.getBreadcrumbs(serializedDoctor),
        internal_linkings: internalLinkings,
        faqs: doctorAutomatedFaqs,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getBlogsReviewedByDoctor(doctorId: number) {
    try {
      const blogs = await this.doctorRepo.getBlogsReviewedByDoctor(doctorId);
      return blogs?.blogs?.length > 0 ? blogs?.blogs : [];
    } catch (error: any) {
      throw error;
    }
  }
  async getAutomatedFaqs(doctorObj, facilities) {
    try {
      let result: any = {
        label: "Related Faqs",
        data: [],
      };

      doctorObj?.educations.length > 0
        ? result.data.push({
            question: `What are ${doctorObj?.full_name}'s qualifications?`,
            answer: await this.generateEducationString(
              doctorObj?.full_name,
              doctorObj?.educations
            ),
          })
        : null;

      doctorObj?.awards.length > 0
        ? result.data.push({
            question: `Has ${doctorObj?.full_name} received any awards?`,
            answer: await this.generateAwardsData(
              doctorObj?.full_name,
              doctorObj?.awards?.slice(0, 3)
            ),
          })
        : null;

      doctorObj?.specializations.length > 0
        ? result.data.push({
            question: `What are the areas of expertise of ${doctorObj?.full_name}?`,
            answer: await this.generateSpecializationData(
              doctorObj?.full_name,
              doctorObj?.specializations?.slice(0, 4)
            ),
          })
        : null;

      doctorObj?.services.length > 0
        ? result.data.push({
            question: `What types of treatment does ${doctorObj?.full_name} provide?`,
            answer: await this.generateServicesData(
              doctorObj?.full_name,
              doctorObj?.services?.slice(0, 6)
            ),
          })
        : null;

      doctorObj?.experience
        ? result.data.push({
            question: `How many years of experience does ${doctorObj?.full_name} have?`,
            answer: `${doctorObj?.full_name} has more than ${doctorObj?.experience} in this field. With extensive expertise and knowledge gained over the years, the doctor has become a highly regarded and trusted professional in the medical field.`,
          })
        : null;

      facilities.length > 0
        ? result.data.push({
            question: `What types of treatment does ${doctorObj?.full_name} provide?`,
            answer: await this.generateFacilitiesData(
              doctorObj?.full_name,
              facilities?.slice(0, 6)
            ),
          })
        : null;

      doctorObj?.memberships.length > 0
        ? result.data.push({
            question: `${doctorObj?.full_name} is a member of which organizations?`,
            answer: await this.generateMembershipsData(
              doctorObj?.full_name,
              doctorObj?.memberships?.slice(0, 6)
            ),
          })
        : null;

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async generateMembershipsData(
    full_name: string,
    memberships: DoctorMembership[]
  ) {
    if (memberships.length > 1) {
      const lastOrganization = memberships.pop();
      return `${full_name} is an active member of organizations like ${memberships.join(
        ", "
      )}, and ${lastOrganization}.`;
    } else {
      return `${full_name} is an active member of organizations like ${memberships[0]}.`;
    }
  }

  async generateFacilitiesData(full_name: string, facilities: Facility[]) {
    const facilityNames = facilities.map((facility) => facility.name);
    return `Patients seeking consultations and treatments ${full_name} can conveniently visit either ${facilityNames.join(
      " or "
    )} to receive expert medical attention and personalized care.`;
  }

  async generateServicesData(full_name: string, services: Service[]) {
    const serviceNames = services.map((service) => service.name);

    if (serviceNames.length > 1) {
      const lastSpecialization = serviceNames.pop();
      return `${full_name} provides various types of treatment, including ${serviceNames.join(
        ", "
      )}, and ${lastSpecialization}.`;
    } else {
      return `${full_name} specializes in ${serviceNames[0]}.`;
    }
  }

  async generateSpecializationData(
    full_name: string,
    specializations: Specialization[]
  ) {
    const specializationNames = specializations.map(
      (specialization) => specialization.name
    );

    if (specializationNames.length > 1) {
      const lastSpecialization = specializationNames.pop();
      return `${full_name} specializes in ${specializationNames.join(
        ", "
      )}, and ${lastSpecialization}.`;
    } else {
      return `${full_name} specializes in ${specializationNames[0]}.`;
    }
  }

  async generateAwardsData(full_name: string, awards: DoctorAward[]) {
    let awardsString = `${full_name} was`;

    awards.forEach((award, index) => {
      awardsString += ` ${award.name} in ${award.year}`;

      if (index !== awards.length - 1) {
        awardsString += ",";
      } else {
        awardsString += ".";
      }
    });

    return awardsString;
  }

  async generateEducationString(
    full_name: string,
    educations: DoctorEducation[]
  ) {
    let educationString = `${full_name} holds an`;
    const degrees = educations
      .filter((education) => education.course)
      .map((education) => {
        const degree = education.field_of_study
          ? `${education.field_of_study} (${education.course})`
          : education.course;
        return degree;
      });

    if (degrees.length === 1) {
      educationString += ` an ${degrees[0]}.`;
    } else if (degrees.length > 1) {
      educationString += ` ${degrees
        .slice(0, -1)
        .join(", ")}, and ${degrees.slice(-1)}.`;
    }

    return educationString;
  }

  getProfileTitle(customPage: Page, serializedDoctor: LooseObject) {
    return customPage?.title
      ? customPage.title
      : serializedDoctor?.specializations?.length > 0
      ? `${serializedDoctor.full_name} - ${serializedDoctor.specializations[0].name} in ${serializedDoctor.city.name} | ClinicSpots`
      : `${serializedDoctor.full_name} - ${serializedDoctor.city.name} | ClinicSpots`;
  }

  async getRelatedSpecializationLocationLinks(
    specialization: GetSpecEntity,
    service: GetServiceEntity,
    countryOrCityId: number,
    pageType: string,
    areaEntity: GetAreaEntity
  ): Promise<{ label: string; links: {} }> {
    try {
      let result: { label: string; links: {} } = {
        label: "",
        links: {},
      };

      enum location {
        COUNTRY = "COUNTRY",
        CITY = "CITY",
        AREA = "AREA",
      }
      let locationType: location = location.CITY;

      if (countryOrCityId) {
        let redisKey = `${REDIS_KEYS.RELATED_SPECIALIZATION_LOCATION_LINKS}:${ASSISTED_KEYS.COUNTRY_ID_OR_CITY_ID}#${countryOrCityId}:${ASSISTED_KEYS.PAGE_TYPE}#${pageType}`;

        if (specialization?.id) {
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specialization.id}`;
        } else if (service?.id) {
          redisKey += `:${ASSISTED_KEYS.SERVICE_ID}#${service.id}`;
        }

        if (areaEntity?.id) {
          redisKey += `:${ASSISTED_KEYS.AREA_ID}#${areaEntity.id}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.DOCTOR,
            this.getRelatedSpecializationLocationLinks.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.DOCTOR,
            this.getRelatedSpecializationLocationLinks.name
          );

          if (
            [
              DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
              "DOCTOR_PROFILE_AREA",
            ].includes(pageType)
          ) {
            locationType = location.AREA;

            let firstLevelAreaIds: number[];

            if (areaEntity?.id) {
              firstLevelAreaIds = await this.areaRepo.getNearByAreaIds(
                areaEntity?.id
              );
            } else {
              const areas = await this.cityRepo.getAreasByCityId(
                countryOrCityId
              );

              //@ts-ignore
              firstLevelAreaIds = _.without(
                areas?.map((area) => {
                  if (area?.id) return area.id;
                }),
                undefined
              );
              firstLevelAreaIds = firstLevelAreaIds.splice(0, 5);
            }

            let areaIds: number[] = [...firstLevelAreaIds];

            if (firstLevelAreaIds.length > 0) {
              for (let i = 0; i < firstLevelAreaIds.length; i++) {
                let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
                  firstLevelAreaIds[i]
                );
                areaIds.push(...secondLevelAreaIds);
              }
            }

            areaIds = _.uniq(areaIds).splice(0, 30);
            const city = await this.cityRepo.getCityById(countryOrCityId);

            if (areaIds.length > 0) {
              for (let index = 0; index < areaIds.length; index++) {
                const areaId = areaIds[index];

                const area = await this.areaRepo.getAreaById(areaId);
                const specs =
                  await this.areaRepo.getSpecializationsHavingDoctorsByAreaId(
                    areaId,
                    specialization?.id ? [specialization.id] : null
                  );

                for (let index = 0; index < specs.length; index++) {
                  const spec = specs[index];

                  if (
                    spec?.id &&
                    city?.id &&
                    area &&
                    areaEntity?.id != area?.id
                  )
                    result.links[
                      `${spec.name}s in ${area.name}`
                    ] = `/${spec.slug}/${city.slug}/${area.slug}`;

                  if (Object.keys(result.links).length > 9) break;
                }
                if (Object.keys(result.links).length > 9) break;
              }
            }
          } else if (
            [
              DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
              DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
              "DOCTOR_PROFILE_CITY",
            ].includes(pageType)
          ) {
            locationType = location.CITY;

            const city = await this.cityRepo.getCityById(countryOrCityId);

            const categories = specialization?.id
              ? await this.specializationRepo.getSpecializationOnlyParentCategories(
                  specialization?.id
                )
              : await this.serviceRepo.getServiceOnlyParentCategories(
                  service?.id
                );

            let specializations: GetSpecEntity[] = [];

            for (let index = 0; index < categories.length; index++) {
              const category = categories[index];
              const specIds =
                await this.categoryRepo.getSpecializationIdsByCategoryId(
                  category?.id
                );

              const specs =
                await this.cityRepo.getSpecializationsHavingDoctorsByCityId(
                  city?.id,
                  specIds
                );

              //@ts-ignore
              specializations.push(...specs);

              if (specializations.length > 9) {
                break;
              }
            }

            specializations = specializations.splice(0, 10);

            specializations.forEach((spec) => {
              if (spec?.id && city?.id) {
                result.links[
                  `${spec.name}s in ${city.name}`
                ] = `/${spec.slug}/${city.slug}`;
              }
            });
          }
        }

        result.label = `Top ${
          Object.keys(result.links).length
        } Related Specializations in ${_.capitalize(locationType)}`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedServiceCityLinks(
    service: GetServiceEntity | undefined,
    specilization: GetSpecEntity | undefined,
    cityId: number
  ) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if ((service?.id || specilization?.id) && cityId) {
        let redisKey = `${REDIS_KEYS.RELATED_SERVICE_LINKS}:${ASSISTED_KEYS.CITY_ID}#${cityId}`;

        if (service?.id)
          redisKey += `:${ASSISTED_KEYS.SERVICE_ID}#${service.id}`;

        if (specilization?.id)
          redisKey += `:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specilization.id}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getRelatedServiceCityLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getRelatedServiceCityLinks.name);

          const city = await this.locationRepo.getCityById(cityId);

          let categories: GetCategoryEntity[] = [];

          if (service?.id)
            categories = await this.serviceRepo.getCategoriesByServiceId(
              service?.id
            );

          if (specilization?.id)
            categories =
              await this.specializationRepo.getCategoriesBySpecializationId(
                specilization?.id
              );

          const serviceIds: number[] =
            await this.categoryRepo.getServiceIdsByCategoryId(
              categories?.[0]?.id
            );

          const services = await this.cityRepo.getServicesHavingDoctorsByCityId(
            cityId,
            serviceIds
          );

          for (let index = 0; index < services.length; index++) {
            const service = services[index];

            if (city && service)
              result.links[
                `${service.name}s in ${city.name}`
              ] = `/${service.slug}/${city.slug}`;

            if (Object.keys(result.links).length >= 10) break;
          }

          result.label = `Top ${
            Object.keys(result.links).length
          } Related Services in City`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getServiceLinksOfDoctorProfile(doctor: {
    services: Service[] | undefined;
    city: { id: number };
    specializations: Specialization[] | undefined;
  }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.SERVICE_LINKS}:${ASSISTED_KEYS.SPECIALIZATION}#${doctor?.specializations}:
        ${ASSISTED_KEYS.SERVICE}#${doctor?.services}:
        ${ASSISTED_KEYS.CITY_ID}#${doctor?.city?.id}`
      );

      if (cacheResults) {
        logCacheHit(ENTITY.CATEGORY, this.getServiceLinksOfDoctorProfile.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.CATEGORY, this.getServiceLinksOfDoctorProfile.name);
        let result: LooseObject = {
          label: "Other Searched Services",
          links: {},
        };
        let category;

        if (
          doctor?.specializations &&
          doctor?.specializations.length > 0 &&
          doctor?.specializations[0]?.id
        ) {
          category =
            await this.specializationRepo.getCategoriesBySpecializationId(
              doctor?.specializations[0]?.id
            )?.[0];
        }
        if (
          doctor?.services &&
          doctor?.services.length > 0 &&
          doctor?.services[0]?.id
        ) {
          category = await this.serviceRepo.getCategoriesByServiceId(
            doctor?.services[0]?.id
          );
        }
        const city: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.locationRepo.getCityById(doctor?.city?.id);

        if (category?.id) {
          const serviceIds: number[] =
            await this.categoryRepo.getServiceIdsByCategoryId(category?.id);

          const services = await this.cityRepo.getServicesHavingDoctorsByCityId(
            doctor?.city?.id,
            serviceIds
          );

          services.forEach((service) => {
            if (service)
              result.links[
                `${service?.name} in ${city?.name}`
              ] = `/${service.slug}/${city?.slug}`;
          });
          if (result.links.length > 0)
            await redisClient.set(
              `${REDIS_KEYS.SERVICE_LINKS}:${ASSISTED_KEYS.SPECIALIZATION}#${doctor?.specializations}:
          ${ASSISTED_KEYS.SERVICE}#${doctor?.services}:
          ${ASSISTED_KEYS.CITY_ID}#${doctor?.city?.id}`,
              JSON.stringify(result),
              {
                EX: EXPIRY.SIXTY_DAYS,
              }
            );
          return result;
        }
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorAnswers(page: Page, xPublicUrl: string, doctorSlug: string) {
    try {
      let customPage: Page = page;
      const doctor = await this.doctorRepo.getDoctorBySlug(doctorSlug);
      if (!doctor?.id) {
        throw new NotFound("Doctor not found or published");
      }

      doctor.memberships = [...new Set(doctor.memberships)];
      doctor.emails = [...new Set(doctor.emails)];
      doctor.phones = [...new Set(doctor.phones)];
      doctor.facilitySlug = [...new Set(doctor.facilitySlug)];

      doctor.awards = _.uniqBy(
        doctor?.awards,
        function (obj: { name: string; year: string }) {
          return obj.name;
        }
      );
      for (const award of doctor?.awards) {
        award.year = award?.year
          ? await this.convertYearToNumber(award?.year)
          : null;
      }

      doctor.registrations = _.uniqBy(
        doctor?.registrations,
        function (obj: {
          council_name: string;
          year_registered: string;
          registration_number: string;
        }) {
          return obj.registration_number;
        }
      );

      for (const registration of doctor?.registrations) {
        registration.year_registered = registration?.year_registered
          ? await this.convertYearToNumber(registration?.year_registered)
          : null;
      }

      doctor.educations = _.uniqBy(
        doctor?.educations,
        function (obj: {
          field_of_study: string;
          course: string;
          college: string;
          graduation_year: string;
        }) {
          return obj.course;
        }
      );
      for (const education of doctor?.educations) {
        education.graduation_year = education?.graduation_year
          ? await this.convertYearToNumber(education?.graduation_year)
          : null;
      }

      doctor.experience = _.uniqBy(
        doctor?.experience,
        function (obj: {
          role: string;
          organization: string;
          started_at: string;
          ended_at: string;
        }) {
          return obj.organization;
        }
      );
      for (const experience of doctor?.experience) {
        experience.started_at = experience?.started_at
          ? await this.convertYearToNumber(experience?.started_at)
          : null;
        experience.ended_at = experience?.ended_at
          ? await this.convertYearToNumber(experience?.ended_at)
          : null;
      }

      let result: any = {
        id: doctor?.id,
        full_name: doctor?.middle_name
          ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
          : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
        slug: doctorSlug,
        url: `/doctor/${doctorSlug}`,
        gender: doctor?.gender,
        bio:
          doctor.autogenerated_bio === 0
            ? doctor.bio
            : await this.getDoctorBioById(doctor.id),
        info: doctor?.info ? doctor?.info : null,
        promotion: Boolean(doctor?.promotion),
        website: doctor?.website,
        display_picture: doctor?.media
          ? {
              url: getImageUrl(doctor.media, "doctor_profile_desktop"),
              alt_text: `${doctor.first_name}'s logo`,
            }
          : {},
        calling_number: doctor?.phones[0] || null,
        emails: doctor?.emails[0] || null,
        phones: doctor?.phones[0] || null,
        answers: await this.getAnswersOfDoctor(doctor?.id),
        memberships: doctor?.memberships[0] ? doctor?.memberships : [],
        awards: doctor?.awards[0]?.name ? doctor?.awards : [],
        registrations: doctor?.registrations[0]?.registration_number
          ? doctor?.registrations
          : [],
        citations: await this.getDoctorCitations(doctor?.id),
        city: { name: doctor?.city_name, slug: doctor?.city_slug },
        educations: doctor?.educations[0]?.course ? doctor?.educations : [],
        experience: this.getDoctorExperience(doctor?.start_year),
        experiences: doctor?.experience[0]?.role ? doctor?.experience : [],
        specializations: await this.doctorRepo.getDoctorSpecializations(
          doctor?.id
        ),
        services: await this.doctorRepo.getDoctorServices(doctor?.id),
      };

      const facilities = await this.getDoctorFacilities(
        doctor?.facilitySlug,
        doctor.id
      );

      return {
        doctor: result,
        facilities: facilities,
        title: customPage?.title
          ? customPage.title
          : result?.specializations?.length > 0
          ? `${result?.full_name} - ${result?.specializations[0].adjective} in ${doctor?.city_name} | ClinicSpots`
          : `${result?.full_name} - ${doctor?.city_name} | ClinicSpots`,
        description: this.getPageDescription(
          customPage,
          result,
          facilities[0]?.name
        ),
        canonical_url: getCanonicalUrl(xPublicUrl),
        lead_form_source: this.getLeadFormSource(result),
        keyword: !customPage?.meta_data["keywords"]
          ? ""
          : customPage?.meta_data["keywords"].join(),
        contact_number: doctor?.promotion ? doctor?.phone : "+91-8451897419",
        breadcrumbs: this.getBreadcrumbs(result),
        //TODO remove from frontend then from backend (null check not present on frontend)
        // specialization_links: this.getSpecializationLinks(result),
        // relevant_links: this.getRelevantLinks(
        //   result.specializations,
        //   facilities
        // ),
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorCitations(doctorId: number) {
    try {
      return this.doctorRepo.getDoctorCitations(doctorId);
    } catch (error) {
      throw error;
    }
  }

  async getDoctorRatings(doctorId: number, promotedDoc: Boolean) {
    try {
      let ratings: {
        average_rating: string;
        rating_count: string;
      } = await this.doctorRepo.getDoctorRatings(doctorId);
      let result: {
        average_rating: number;
        rating_count: number;
      } = {
        average_rating: 0,
        rating_count: 0,
      };
      promotedDoc
        ? (result.average_rating = 4.5)
        : (result.average_rating = parseFloat(ratings.average_rating));
      result.rating_count = parseInt(ratings.rating_count);
      return result;
    } catch (error) {
      throw error;
    }
  }

  getDoctorExperience(start_year: number) {
    const experienceYear: number = new Date().getFullYear() - start_year;
    return experienceYear > 1
      ? `${experienceYear} years of experience`
      : `${experienceYear} year of experience`;
  }

  async getAnswersOfDoctor(doctorId: number, limit?: number) {
    try {
      let answers: any[];
      if (limit) {
        answers = await this.doctorRepo.getAnswersOfDoctor(doctorId, limit);
      } else {
        answers = await this.doctorRepo.getAnswersOfDoctor(doctorId);
      }

      let answersArr: {
        body: string;
        answered_on: string;
        question: {
          body: string;
          url: string;
          meta_text: string;
        };
      }[] = [];

      if (answers.length > 0) {
        answers.forEach(
          (answer: {
            updated_at: string;
            answer: string;
            question: string;
            slug: string;
            patient_age: number;
            patient_gender: string;
          }) => {
            let result = {
              body: "",
              answered_on: this.getLastEditAttribute(answer?.updated_at),
              question: {
                body: "",
                url: "",
                meta_text: "",
              },
            };
            result.body = answer?.answer;
            result.answered_on = this.getLastEditAttribute(answer?.updated_at);
            result.question.body = answer?.question;
            result.question.url = `/question/${answer?.slug}`;
            result.question.meta_text =
              answer?.patient_age && answer?.patient_gender
                ? `${answer?.patient_gender} | ${answer?.patient_age} `
                : "";
            answersArr.push(result);
          }
        );
      }
      return answersArr;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedSpecializationAreaLinks(
    specializationId: number | undefined,
    area: GetAreaEntity
  ) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      if (specializationId && area?.id) {
        const redisKey = `${REDIS_KEYS.RELATED_SPECIALIZATION_LINKS}:${ASSISTED_KEYS.SPECIALIZATION_ID}#${specializationId}:${ASSISTED_KEYS.AREA_ID}#${area.id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.DOCTOR,
            this.getRelatedSpecializationAreaLinks.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.DOCTOR,
            this.getRelatedSpecializationAreaLinks.name
          );

          const categories =
            await this.specializationRepo.getCategoriesBySpecializationId(
              specializationId
            );

          const specializationIds: number[] =
            await this.categoryRepo.getSpecializationIdsByCategoryId(
              categories?.[0]?.id
            );

          const specializations =
            await this.areaRepo.getSpecializationsHavingDoctorsByAreaId(
              area.id,
              specializationIds
            );

          if (specializations.length > 0)
            specializations.forEach((specialization) => {
              if (specialization)
                result.links[
                  `${specialization.name}s in ${area.name}`
                ] = `/${specialization.slug}/${area.slug}`;
            });

          result.label = `Top ${
            Object.keys(result.links).length
          } Related Specilizations in Areas`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getOtherSpecializationLinks(cityId: number) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      if (cityId) {
        const redisKey = `${REDIS_KEYS.OTHER_SPECIALIZATION_LINKS}:${ASSISTED_KEYS.CITY_ID}:${cityId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getOtherSpecializationLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getOtherSpecializationLinks.name);

          const city = await this.cityRepo.getCityById(cityId);
          const parentCategories =
            await this.categoryRepo.getParentCategories();

          for (let index = 0; index < parentCategories.length; index++) {
            const category = parentCategories[index];
            const specilizations =
              await this.cityRepo.getSpecializationsHavingDoctorsByCategoryIdCityId(
                category?.id,
                cityId
              );

            specilizations.forEach((specialization) => {
              if (specialization?.id && city?.id)
                result.links[
                  `${specialization.name} in ${city.name}`
                ] = `/${specialization.slug}/${city.slug}`;
            });

            if (Object.keys(result.links).length >= 10) break;
          }

          result.label = `Top ${
            Object.keys(result.links).length
          } Other Specializations in City`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.THIRTY_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  getBreadcrumbs(doctor: LooseObject) {
    try {
      let breadcrumbs: LooseObject = { Home: "/" };

      if (doctor?.specializations && doctor?.specializations.length > 0) {
        breadcrumbs[
          doctor.specializations[0].name + " in " + doctor.city.name
        ] = "/" + doctor.specializations[0].slug + "/" + doctor.city.slug;
        breadcrumbs[doctor.full_name] = doctor.slug;
      } else {
        breadcrumbs[doctor.full_name] = doctor.slug;
      }

      return breadcrumbs;
    } catch (error: any) {
      throw error;
    }
  }

  getLeadFormSource(doctor: {
    specializations: Specialization[];
    city: {
      name: string;
      slug: string;
    };
    slug: string;
  }) {
    try {
      let lead_form_source: {
        source: string;
        service: null;
        specialization: {
          id: number;
          name: string;
        };
      } = {
        source: "",
        service: null,
        specialization: {
          id: 0,
          name: "",
        },
      };
      lead_form_source.source = `${doctor?.city?.slug}-${doctor?.slug}`;
      if (doctor?.specializations.length >= 1) {
        lead_form_source.specialization.name =
          doctor?.specializations[0].adjective;
        lead_form_source.specialization.id = doctor?.specializations[0].id;
      }
      return lead_form_source;
    } catch (error: any) {
      throw error;
    }
  }

  getPageDescription(
    customPage: Page,
    doctor: LooseObject,
    facilityName: string
  ) {
    try {
      if (customPage?.description) {
        return customPage.description;
      } else if (
        doctor?.specializations &&
        doctor?.specializations.length > 0
      ) {
        if (facilityName) {
          return `${doctor?.full_name} - ${doctor?.specializations[0].name} in ${doctor?.city?.name}. View education, awards, and specialities for ${doctor?.full_name}. Associated with ${facilityName}.`;
        }

        return `${doctor?.full_name} - ${doctor?.specializations[0].name} in ${doctor?.city?.name}. View education, awards, and specialities for ${doctor?.full_name}.`;
      } else {
        if (facilityName) {
          return `${doctor?.full_name} - ${doctor?.city?.name}. View education, awards, and specialities for ${doctor?.full_name}. Associated with ${facilityName}.`;
        }

        return `${doctor?.full_name} - ${doctor?.city?.name}. View education, awards, and specialities for ${doctor?.full_name}.`;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorFacilities(facilitySlugs: string[], docId: number) {
    try {
      if (facilitySlugs.length > 0 && docId) {
        const redisKey = `${REDIS_KEYS.DOCTOR_FACILITES}:${ASSISTED_KEYS.FACILITY_SLUGS}:${facilitySlugs}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorFacilities.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorFacilities.name);

          const facSlugs = _.without(facilitySlugs, null);

          let result: Facility[] = [];

          for (let facilitySlug of facSlugs) {
            let visitingFacility: any = {};
            const facility = await this.facilityRepo.profile(facilitySlug);

            const facilityLogos = _.uniqBy(
              facility?.media,
              function (obj: { name: string; purpose: string }) {
                return obj.name;
              }
            ).filter((obj) => {
              return obj.purpose === "logo";
            });

            visitingFacility.logo =
              facilityLogos.length > 0
                ? {
                    url: getImageUrl(
                      facilityLogos?.[0]?.name,
                      "facility_profile_desktop"
                    ),
                    alt_text: `${facility?.name}'s logo`,
                  }
                : {};

            visitingFacility.id = facility?.id;
            visitingFacility.name = facility?.name;
            visitingFacility.url =
              facility?.status_id === 1
                ? `/${_.toLower(facility.type)}/${facility?.slug}`
                : null;
            visitingFacility.slug = facility?.slug;
            let fullAddress = " ";
            if (facility?.address_line)
              fullAddress = `${facility?.address_line}`;

            if (facility?.additional_address_line && fullAddress.length > 0)
              fullAddress = `${fullAddress}, ${facility?.additional_address_line}`;

            if (facility?.additional_address_line && fullAddress.length === 0)
              fullAddress = `${facility?.additional_address_line}`;

            if (facility?.landmark && fullAddress.length > 0)
              fullAddress = `${fullAddress}, ${facility?.landmark}`;

            if (facility?.landmark && fullAddress.length === 0)
              fullAddress = `${facility?.landmark}`;
            visitingFacility.full_address = fullAddress;
            visitingFacility.calling_number = facility?.phone;
            visitingFacility.map_link =
              facility?.latitude && facility?.longitude
                ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility?.latitude},${facility?.longitude}`
                : null;
            visitingFacility.is_published =
              facility?.status_id === 1 ? true : false;

            visitingFacility.city = {
              name: facility?.city_name,
              slug: (await this.cityRepo.getCityById(facility?.city_id))?.slug,
            };
            visitingFacility.area = {};
            visitingFacility.area.name = facility?.area?.name;
            visitingFacility.area.slug = (
              await this.areaRepo.getAreaById(facility?.area_id)
            )?.slug;
            visitingFacility.area.id = (
              await this.areaRepo.getAreaById(facility?.area_id)
            )?.id;
            visitingFacility.area.city = {};
            visitingFacility.area.city["name"] = facility?.city_name;
            visitingFacility.area.meta_data = facility?.area?.meta_data;

            let doctorVisits = await getQueryManager()
              .createQueryBuilder(DoctorVisit, "dv")
              .select([
                "dv.fee AS fee",
                "dv.on_call AS on_call",
                "dv.visiting_hours AS visiting_hours",
                "slug.slug AS slug",
              ])
              .innerJoin("dv.doctor", "doctor", "doctor.id = dv.doctor_id")
              .innerJoin("doctor.slug", "slug", "slug.sluggable_type ='Doctor'")
              .where("slug.sluggable_id = :docId", { docId })
              .andWhere("dv.facility_id = :facilityId", {
                facilityId: facility?.id,
              })
              .getRawMany();

            doctorVisits = doctorVisits.map((obj) => {
              return {
                on_call: obj.on_call === 1 ? true : false,
                visiting_hours: obj?.visiting_hours?.display,
                availability: this.getAvailabilityAttribute(
                  obj?.visiting_hours
                ),
                ..._.omit(obj, ["on_call", "visiting_hours", "availability"]),
              };
            });

            visitingFacility.fee = doctorVisits[0]?.fee;
            visitingFacility.on_call = doctorVisits[0]?.on_call;
            visitingFacility.visiting_hours = doctorVisits[0]?.visiting_hours;
            visitingFacility.availability = doctorVisits[0]?.availability;

            result.push(visitingFacility);
          }

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.FOURTEEN_DAYS,
          });

          return result;
        }
      }
    } catch (error: any) {
      throw error;
    }
  }

  convertTime12to24(time12h: any) {
    try {
      if (time12h) {
        const [time, modifier] = time12h?.split(" ");

        let [hours, minutes] = time?.split(":");

        if (hours === "12") {
          hours = "00";
        }

        if (modifier === "pm") {
          hours = parseInt(hours, 10) + 12;
        }

        return `${hours}:${minutes}`;
      } else return "";
    } catch (error: any) {
      throw error;
    }
  }

  find_available_now(times: any[]) {
    try {
      let flag: boolean = false;
      let now: Date = new Date();
      let last_leaving_time = 0;
      let temp_array = {};
      let text = now.toLocaleTimeString();
      let currentTimeIn24hrs = this.convertTime12to24(text);
      let currentTimeInMilliSeconds =
        Number(currentTimeIn24hrs.split(":")[0]) * 60 * 60 * 1000 +
        Number(currentTimeIn24hrs.split(":")[1]) * 60 * 1000;
      times.forEach((time: { visiting_time: any; leaving_time: any }) => {
        let vis = this.convertTime12to24(time?.visiting_time);

        let lea = this.convertTime12to24(time?.leaving_time);
        let visiting_time =
          Number(vis.split(":")[0]) * 60 * 60 * 1000 +
          Number(vis.split(":")[1]) * 60 * 1000;
        let leaving_time =
          Number(lea.split(":")[0]) * 60 * 60 * 1000 +
          Number(lea.split(":")[1]) * 60 * 1000;

        if (
          visiting_time <= currentTimeInMilliSeconds &&
          currentTimeInMilliSeconds <= leaving_time
        ) {
          if (leaving_time - currentTimeInMilliSeconds > 7200000) {
            temp_array = { message: "Available Now" };
          } else {
            temp_array = {
              message: `Available till ${time.leaving_time}`,
            };
          }
          flag = true;
        }
        last_leaving_time =
          leaving_time > last_leaving_time ? leaving_time : last_leaving_time;
      });
      if (!flag) {
        if (currentTimeInMilliSeconds > last_leaving_time) {
          temp_array = {
            message: "Visits next on",
          };
        } else {
          temp_array = {
            message: "Available today",
            time: times,
          };
        }
      }

      return temp_array;
    } catch (error: any) {
      throw error;
    }
  }

  getAvailabilityAttribute(visiting_hours: {
    available: { [x: string]: any };
  }) {
    try {
      let result = {};
      if (visiting_hours?.available) {
        let todayDate = new Date();
        /** For sorting open hours in order */
        let days: any = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ]; // Defining the order of days in a week
        let todayDay = days[todayDate.getDay()];
        let flag = true;

        if (visiting_hours.available[todayDay]) {
          let result: any = this.find_available_now(
            visiting_hours.available[todayDay]
          );
          if (result.message == "Visits next on") {
            flag = false;
          }
        }
        let daysNew = [];
        if (!visiting_hours.available[todayDay] || flag == false) {
          daysNew = daysNew.concat(
            days.slice(todayDate.getDay() + 1, days.length),
            days.slice(0, todayDate.getDay())
          );

          for (let i = 0; i < daysNew.length; i++) {
            if (visiting_hours.available[daysNew[i]]) {
              result = {
                message: "Next available - " + daysNew[i],
                time: visiting_hours.available[daysNew[i]],
              };
              break;
            }
          }
        }
      }

      return Object.keys(result).length > 0 ? result : null;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * ---------------------------
   * For Mobile App ------------
   * ---------------------------
   */
  getAreaDoctorIds(areaId: number, specializationId: number, doctorId: number) {
    return this.doctorRepo.getAreaDoctorIds(areaId, specializationId, doctorId);
  }

  async getListingPages(doctorId: number) {
    let result = await this.doctorRepo.getListingPages(doctorId);

    return result;
  }
}

export default DoctorService;
