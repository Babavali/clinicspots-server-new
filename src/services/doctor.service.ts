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
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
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
  GetSlugEntity,
  GetSpecEntity,
} from "../types/GetEntity.type";
import { formatDate, sendRedisResponse } from "../utils/index.util";
import LooseObject from "../types/LooseObject";
import config from "../config";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { FilteringObj } from "../utils/type";
import { VIEWS_TYPE } from "../utils/enums/viewsType.enum";
import { validationRulesDoctorListing } from "../utils/validationRules";
import moment from "moment";
import { REVIEW_ENTITY_TYPE } from "../utils/enums/facilityType.enum";
import { DoctorProfileTranslation } from "../entity/doctorProfileTranslation";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { DoctorListingTranslation } from "../entity/doctorListingTranslation.entity";


type MetaData = {
  service?: string;
  specialization?: string;
  category?: string;
  city?: string;
  country?: string;
  area?: string;
  type_text: any;
  geo_text?: string;
  total?: number;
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
  protected utilityRepo = container.cradle.utilityRepository;
  protected utilityService = container.cradle.utilityService;
  protected leadRepo = container.cradle.leadRepository;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected topCityIdsIndia = [2707, 706, 1558, 3659, 4460, 2763, 783, 5583];
  protected topCityIdsTurkey = [40690, 40331, 40349, 40468, 40708];
  protected utilityRepository = container.cradle.utilityRepository;
  protected profileEntitiesRepo = container.cradle.profileEntitiesRepo;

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
    {
      customPage,
      xPublicUrl,
    }: { customPage: Page | undefined; xPublicUrl: string },
    pageOptionsDto: PageOptionsDto,
    langCode: string = "en",
    filteringObj: FilteringObj,
    deviceType: string,
    isNew = 0,
    docCount = 0
  ) {
    try {
      let output;
      if (
        ["ar", "fr", "de", "tr", "bn", "ru", "hi", "es", "te", "ta"].includes(
          langCode
        )
      ) {
        const translation = await this.getDoctorTranslated(
          customPage?.id,
          langCode,
          xPublicUrl
        );
        const content = await translation?.translation;
        if (content) {
          const total = content.doctors.data.length;
          content.doctors.meta = new PageMetaDto({ total, pageOptionsDto });
          content.is_translated = true;
          content.doctors.data = content.doctors.data.slice(
            pageOptionsDto.skip,
            pageOptionsDto.skip + pageOptionsDto?.perPage
          );
          content.canonical_url = getCanonicalUrl(
            xPublicUrl,
            langCode,
            pageOptionsDto
          );
          output = content;
        }
      }
      if (!output) {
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
          total: 0,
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
        const filters = Object.values(filteringObj).filter(
          (value) => value !== undefined
        ).length;

        if (filters > 0)
          doctors = await this.doctorRepo.getDoctorListingWithFilter(
            customPage,
            { specializationOrService, countryOrCity, area, pageType },
            pageOptionsDto,
            filteringObj,
            isNew
          );
        else {
          doctors = docCount
            ? await this.doctorRepo.getAllDoctorListing(
                customPage,
                { specializationOrService, countryOrCity, area, pageType },
                pageOptionsDto,
                docCount
              )
            : await this.doctorRepo.getDoctorListingWithoutFilter(
                customPage,
                { specializationOrService, countryOrCity, area, pageType },
                pageOptionsDto,
                isNew
              );
        }
        let ratingsTotal: number = 0;
        let ratingsCount: number = 0;
        const result: any = await Promise.all(
          doctors.data.map(async (doctor) => {
            await this.utilityService.updateViewCountInRedisCache(
              doctor.id,
              ENTITY.DOCTOR,
              VIEWS_TYPE.IMPRESSION,
              xPublicUrl,
              pageOptionsDto.page
            );
            //doctor.memberships = [...new Set(doctor.memberships)];
            //doctor.educationsArr = [...new Set(doctor.educationsArr)];

            // doctor.experience = _.uniqBy(
            //   doctor?.experience,
            //   (obj: {
            //     role: string;
            //     organization: string;
            //     started_at: string;
            //     ended_at: string;
            //   }) => obj.organization
            // ).map((experience) => {
            //   return {
            //     role: experience.role,
            //     organization: experience.organization,
            //     started_at: experience.started_at,
            //     ended_at: experience.ended_at,
            //   };
            // });

            // doctor.awards = _.uniqBy(
            //   doctor?.awards,
            //   (obj: { name: string; year: string }) => obj.name
            // ).map((award) => {
            //   return {
            //     name: award.name,
            //     year: award.year,
            //   };
            // });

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
                google_map_link: string;
                fee: number;
                on_call: boolean;
                city_name: string;
                visiting_hours: string;
                country_code: string;
                calling_number: string;
                logo: any;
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
                google_map_link: facility.google_map_link,
                fee: facility.fee,
                on_call: facility.on_call,
                visiting_hours: facility.visiting_hours,
                country_code: facility.country_code,
                calling_number: facility.calling_number,
              };
            });
            doctor.facilities = doctor?.facilities.filter(
              (facility: { id: number }) => facility.id != null
            );
            doctor.facilities = await Promise.all(
              doctor.facilities.map(async (facility) => {
                const facilityMedia = (
                  await this.utilityRepo.getMediaByEntity(
                    facility.id,
                    REVIEW_ENTITY_TYPE.FACILITY,
                    "logo"
                  )
                )?.media;
                facility.logo = {
                  url: getImageUrl(facilityMedia),
                  alt_text: `${facility.name}'s logo`,
                };
                return facility;
              })
            );

            // doctor.registrations = _.uniqBy(
            //   Array.isArray(doctor?.registrations) ? doctor?.registrations : [],
            //   (obj: { registration_number: string }) => obj.registration_number
            // );

            // for (const registration of doctor?.registrations || []) {
            //   if (
            //     typeof registration === "object" &&
            //     registration.year_registered
            //   ) {
            //     registration.year_registered = await this.convertYearToNumber(
            //       registration.year_registered
            //     );
            //   }
            // }
            const rating: {
              average_rating: number;
              rating_count: number;
            } = await this.getDoctorRatings(
              doctor?.id,
              Boolean(doctor?.promotion)
            );

            if (rating?.average_rating) {
              ratingsTotal += rating?.average_rating * rating?.rating_count;
              ratingsCount += rating?.rating_count;
            }

            const answers = await this.getAnswersOfDoctor(doctor?.id);
            const answer: {
              answer_count: number;
              answer_url: string | null;
            } = {
              answer_count: answers.length,
              answer_url:
                answers.length > 4
                  ? `/doctor/${doctor?.doctorSlug}/questions`
                  : null,
            };

            const dates = [
              moment().subtract(1, "months").toISOString().slice(0, 10),
              moment().subtract(2, "months").toISOString().slice(0, 10),
              moment().subtract(3, "months").toISOString().slice(0, 10),
            ];
            let totalViews = 0;
            for (const date of dates) {
              const views =
                (
                  await this.utilityRepo.getViewCount(
                    doctor.id,
                    ENTITY.DOCTOR,
                    VIEWS_TYPE.VIEW,
                    {
                      date,
                    },
                    null
                  )
                ).view_count || 0;
              totalViews = totalViews + parseInt(views, 10);
            }
            return {
              id: doctor.id,
              filtered_doctor: doctor.filteredDoctor,
              full_name: doctor?.middle_name
                ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name || ""}`.trim()
                : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name || ""}`.trim(),
              slug: doctor?.doctorSlug,
              city: { id: doctor?.city_id, name: doctor?.city_name },
              url: `/doctor/${doctor?.doctorSlug}`,
              //bio: null,
              // registrations: doctor?.registrations[0]?.registration_number
              //   ? doctor?.registrations
              //   : [],
              text_info: doctor?.custom_page_meta?.text_info,
              // TODO (Cache and make it more optimize)
              auto_text_info: await this.getDoctorTextInfo(doctor),
              gender: doctor?.gender,
              promotion: Boolean(doctor?.promotion),
              verified: doctor?.verified_at ? true : false,
              popular: totalViews >= 100 ? true : false,
              call_now_status: doctor?.call_now_status,
              book_appointment_status: doctor?.book_appointment_status,
              video_appointment_status: doctor?.video_appointment_status,
              is_connected: doctor?.is_connected,
              website: doctor?.website,
              display_picture: doctor?.media
                ? {
                    url: getImageUrl(
                      doctor.media,
                      "doctor_listing",
                      deviceType
                    ),
                    alt_text: `${doctor.first_name}'s logo`,
                  }
                : {},
              calling_number: doctor?.phone || doctor?.docPhone || null,
              whatsapp_number: doctor?.whatsapp_number || null,
              // memberships:
              //   doctor?.memberships?.length > 0 ? doctor?.memberships : [],
              emails: doctor?.email || null,
              // educations:
              //   doctor?.educationsArr?.length > 0 ? doctor.educationsArr : [],
              experience: this.getDoctorExperience(doctor?.start_year),
              // experiences:
              //   doctor?.experience.length > 0 ? doctor.experience : [],
              specializations: await this.fetchDoctorSpecializations(doctor.id),
              services: null,
              facilities:
                pageType.indexOf("city") > -1 || pageType.indexOf("area") > -1
                  ? await this.getFacilitiesVisited(
                      doctor.id,
                      doctor?.facilities,
                      countryOrCity,
                      area
                    )
                  : await this.getFacilitiesVisited(
                      doctor.id,
                      doctor?.facilities
                    ),
              ratings: rating,
              answers: answer,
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
          this.getRelatedSpecializationLocationLinks(
            specialization,
            service,
            countryOrCity,
            pageType,
            area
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
            countryOrCity,
            area
          ),
          this.getSpecializationLinksByLocation(
            service,
            specialization,
            countryOrCity,
            pageType
          ),
        ]);
        metaData.total = doctors.meta.total;

        const updatedAt = customPage?.updated_at || "";
        let formattedLastUpdatedText = "";
        if (updatedAt) {
          const date = new Date(updatedAt);

          // Function to get the ordinal suffix
          const getOrdinalSuffix = (day) => {
            if (day > 3 && day < 21) return "th"; // 4th to 20th
            const lastDigit = day % 10;
            if (lastDigit === 1) return "st";
            if (lastDigit === 2) return "nd";
            if (lastDigit === 3) return "rd";
            return "th";
          };

          // Format the date
          const day = date.getDate();
          const month = date.toLocaleString("en-US", { month: "long" });
          const year = date.getFullYear();
          formattedLastUpdatedText = `${day}${getOrdinalSuffix(
            day
          )} ${month} ${year}`;
        }
        output = {
          doctors: {
            data: result,
            meta: doctors.meta,
          },
          ratings: {
            average_rating:
              Math.ceil(100 * (ratingsTotal / ratingsCount)) / 100,
            rating_count: ratingsCount,
          },
          listing_type: pageType,
          last_updated:
            formattedLastUpdatedText.length > 0
              ? formattedLastUpdatedText
              : null,
          title: this.getListingPageTitle(customPage, metaData),
          page_heading: this.getPageHeading(metaData),
          table_heading: this.getTableHeading(metaData),
          description: this.getListingPageDescription(
            customPage,
            metaData,
            pageType
          ),
          robots: this.robots(customPage, doctors.meta.total, doctors.meta),
          canonical_url: getCanonicalUrl(xPublicUrl, "", pageOptionsDto),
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
          lead_form_source: await this.getLeadFormSource(
            specialization,
            service
          ),
          custom_links: await this.getCustomListingLinks(customPage),
          related_faqs: await this.doctorRepo.getFaqsById(
            customPage?.meta_data.faqs
          ),
          related_questions: await this.getRelatedQuestions(
            specialization,
            service,
            specializationOrService
          ),
          entity: await this.utilityService.getEntity(
            null,
            specialization,
            service
          ),
          related_cost_pages: await this.getRelatedCostPages(
            service,
            specialization,
            pageType,
            countryOrCity,
            specializationOrService
          ),
          internal_linkings: internalLinkings,
          youtube_details: customPage?.youtube_details || {},
          is_translated: await this.getIsDoctorListingTranslated(xPublicUrl),
        };

        // if ((await this.getIsDoctorListingTranslated(xPublicUrl)) === false) {
        //   await this.utilityService.insertUrlToTranslateInRedisCache(
        //     xPublicUrl,
        //     ENTITY.DOCTOR_LISTING
        //   );
        // }
      }
      return output;
    } catch (error: any) {
      throw error;
    }
  }

  async getIsDoctorListingTranslated(url: string) {
    try {
      let doc;
      if (url) {
        doc = await freegetQueryManager()
          .createQueryBuilder(
            DoctorListingTranslation,
            "doctorListingTranslation"
          )
          .select("doctorListingTranslation.id AS id")
          .where(
            "doctorListingTranslation.url = :url AND doctorListingTranslation.translatable_type = 'Doctor Listing'",
            { url }
          )
          .getRawOne();
      }
      if (doc) {
        return true;
      } else {
        return false;
      }
    } catch (error) {
      throw error;
    }
  }

  async getDoctorTranslated(
    docId: number | undefined,
    langCode: string,
    url: string
  ) {
    try {
      const redisKey = `${REDIS_KEYS.TRANSLATED_DOCTOR}:${ASSISTED_KEYS.CUSTOM_PAGE_ID}#${docId}:${ASSISTED_KEYS.X_PUBLIC_URL}#${url}:${ASSISTED_KEYS.LANG_CODE}#${langCode}`;
      const cacheResults = await redisClient.get(redisKey);
      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getDoctorTranslated.name);

        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getDoctorTranslated.name);
        let doc;
        if (docId) {
          doc = await freegetQueryManager()
            .createQueryBuilder(
              DoctorListingTranslation,
              "doctorListingTranslation"
            )
            .select(["doctorListingTranslation.translation AS translation"])
            .where(
              "doctorListingTranslation.translatable_id = :docId AND doctorListingTranslation.translatable_type = 'Doctor Listing'",
              { docId }
            )
            .andWhere("doctorListingTranslation.language_code = :langCode", {
              langCode,
            })
            .getRawOne();
        } else if (url) {
          doc = await freegetQueryManager()
            .createQueryBuilder(
              DoctorListingTranslation,
              "doctorListingTranslation"
            )
            .select(["doctorListingTranslation.translation AS translation"])
            .where(
              "doctorListingTranslation.url = :url AND doctorListingTranslation.translatable_type = 'Doctor Listing'",
              { url }
            )
            .andWhere("doctorListingTranslation.language_code = :langCode", {
              langCode,
            })
            .getRawOne();
        }
        this.utilityService.parseJSONFields(doc);
        if (doc?.translation) {
          await redisClient.set(redisKey, JSON.stringify(doc), {
            EX: EXPIRY.ONE_DAY,
          });
          return doc;
        } else {
          return null;
        }
      }
    } catch (error) {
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

      const categories =
        await this.specializationRepo.getCategoriesBySpecializationId(
          specialization?.id
        );

      const catIds = categories
        .map((cat) => {
          return cat?.id;
        })
        .filter((id) => {
          return id;
        });

      let promisedArr: any = [];

      catIds.forEach((catId) => {
        promisedArr.push(
          this.categoryRepo.getSpecializationIdsByCategoryId(catId)
        );
      });

      let specializationIds = await Promise.all(promisedArr);
      specializationIds = _.flatten(specializationIds);

      const topSpecializations =
        locationType === location.CITY
          ? await this.cityRepo.getTopSpecializationsHavingDoctorsByCityId(
              city?.id,
              specializationIds
            )
          : await this.countryRepo.getTopSpecializationsHavingDoctorsByCountryId(
              country?.id,
              specializationIds
            );

      if (locationType === location.CITY) {
        topSpecializations.forEach((spec) => {
          if (spec && city && specialization?.id != spec?.id)
            result.links[
              `${spec.name} near ${city.name}`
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

      result.label = country?.name
        ? `Top Doctors in ${country.name} by Speciality`
        : `Top Related Speciality Doctors near ${city?.name}`;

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
            if (service_ids.length > 0 && countryOrCityId) {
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
    countryOrCityId: number,
    area?: GetAreaEntity
  ): Promise<{ label: string; links: {} }> {
    try {
      console.log(area);

      let result: { label: string; links: {} } = {
        label: "",
        links: {},
      };

      let categories: GetCategoryEntity[] = [];
      let country: GetCountryEntity = null;
      enum location {
        CITY = "CITY",
        COUNTRY = "COUNTRY",
        AREA = "AREA",
      }

      let locationType: location = location.CITY;
      let city: GetCityEntity = null;

      if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
          "DOCTOR_PROFILE",
        ].includes(pageType)
      ) {
        locationType = location.AREA;

        country = await this.cityRepo.getCountryByCityId(countryOrCityId);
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
        city = await this.cityRepo.getCityById(countryOrCityId);
        let serviceIds: number[] =
          await this.categoryRepo.getServiceIdsByCategoryIds(
            categoryIds,
            ENTITY.CITY
          );

        const services = await this.cityRepo.getServicesHavingDoctorsByAreaId(
          area?.id,
          serviceIds
        );

        services.forEach((serviceObj) => {
          if (serviceObj && city && serviceObj.id != service?.id)
            result.links[
              `${serviceObj?.name} near ${area?.name}, ${city.name}`
            ] = `/${serviceObj.slug}/${city.slug}/${area?.slug}`;
        });
      } else if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
          "DOCTOR_PROFILE",
        ].includes(pageType)
      ) {
        locationType = location.CITY;

        country = await this.cityRepo.getCountryByCityId(countryOrCityId);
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
        city = await this.cityRepo.getCityById(countryOrCityId);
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
              `${serviceObj?.name} near ${city.name}`
            ] = `/${serviceObj.slug}/${city.slug}`;
        });
      } else if (
        [
          DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
        ].includes(pageType)
      ) {
        locationType = location.COUNTRY;
        country = await this.countryRepo.getCountryById(countryOrCityId);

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

      result.label =
        locationType === location.COUNTRY && country?.name
          ? `Top Doctors Specializing in Related Services in ${country.name}`
          : locationType === location.CITY && city?.name
          ? `Top Doctors Specializing in Related Services in ${city?.name}`
          : `Top Doctors Specializing in Related Services in ${area?.name}`;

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
        const redisKey = `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE}#${specializationOrService.sluggable_type}:${ASSISTED_KEYS.SPECIALIZATION_OR_SERVICE_ID}#${specializationOrService.sluggable_id}`;

        const cacheResults = await redisClient.get(redisKey);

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
            questions = questionsLength > 0 ? questions?.slice(0, 5) : [];

            let questionsArray: any = [];

            questions?.forEach((question) => {
              questionsArray.push({
                body: question.body,
                slug: question.slug,
                meta_text:
                  question?.patient_age && question.patient_gender
                    ? `${question?.patient_gender} | ${question?.patient_age}`
                    : null,
                updated_at: formatDate(new Date(question.updated_at)),

                top_answer: {
                  body: question.answer_body,
                  author: {
                    author_type: question.answer_author_type,
                    full_name:
                      `${question?.title_name} ${question?.first_name} ${question?.last_name}`.trim(),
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

            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.SEVEN_DAYS,
            });
          }
        }
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getListingFaqs(specializationOrService: Slug) {
    try {
      let result: {
        label: string;
        data: {
          id: number;
          question: string;
          answer: string;
          answer_string: string;
        }[];
      } = {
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
            result.data = (
              await this.specializationRepo.getFaqsBySpecilizationId(
                specializationOrService.sluggable_id
              )
            ).map((faq) => ({
              ...faq,
              answer_string: faq.answer.replace(/<\/?[^>]+(>|$)/g, ""),
            }));
          } else if (
            specializationOrService?.sluggable_type ===
            _.capitalize(ENTITY.SERVICE)
          ) {
            const faqs = await this.serviceRepo.getFaqsByServiceId(
              specializationOrService.sluggable_id
            );
            result.data = faqs.map((faq) => ({
              ...faq,
              answer_string: faq.answer.replace(/<\/?[^>]+(>|$)/g, ""),
            }));
          }

          // if (result.data.length > 10) {
          //   result.data = result.data.slice(0, 10);
          // }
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
        let country;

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
            country = await this.countryRepo.getCountryById(cityOrCountryId);
            topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                cityOrCountryId,
                null,
                specialization?.id
              );
          } else if (
            [DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf()].includes(pageType)
          ) {
            country = await this.countryRepo.getCountryById(cityOrCountryId);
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
            country = await this.cityRepo.getCountryByCityId(cityOrCountryId);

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
            country = await this.cityRepo.getCountryByCityId(cityOrCountryId);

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
                  `${service.name} near ${city.name}`
                ] = `/${service.slug}/${city.slug}`;
              } else if (specialization?.id) {
                result.links[
                  `${specialization.name} near ${city.name}`
                ] = `/${specialization.slug}/${city.slug}`;
              }
            }
          });

          result.label = `Top ${
            specialization?.name || service?.name
          }s in Other Top Cities of ${country?.name}`;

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
    customPage: Page | undefined
  ): Promise<{ label: string; links: LooseObject }> {
    try {
      let result: { label: string; links: LooseObject } = {
        label:
          customPage?.meta_data["side_links"]?.["label"] || "Relevant Links",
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

        if (country?.id) breadcrumbs[metaData.type_text] = `/${baseSlug}`;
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

        const country: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.cityRepo.getCountryByCityId(countryOrCityId);

        if (city?.id) {
          if (country?.id) {
            breadcrumbs[metaData.type_text] = `/${baseSlug}`;
          }
          breadcrumbs[`${metaData.city}`] = `/${baseSlug}/${city?.slug}`;
        }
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

        const country: {
          id: number;
          name: string;
          slug: string;
        } | null = await this.countryRepo.getCountryByCityId(countryOrCityId);

        if (city?.id && area?.id) {
          if (country?.id) {
            breadcrumbs[metaData.type_text] = `/${baseSlug}`;
          }
          breadcrumbs[city.name] = `/${baseSlug}/${city.slug}`;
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
    customPage: Page | undefined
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

  getPageHeading(metaData: MetaData): string {
    try {
      let typeText = metaData.type_text;

      if (metaData?.total && metaData.total >= 10) {
        // return `${metaData.total}+ Best ${typeText} in ${
        //   metaData.geo_text ? metaData.geo_text : "& Nearby"
        // }`;
        return `Best ${typeText} in ${
          metaData.geo_text ? metaData.geo_text : "& Nearby"
        }`;
      } else {
        return `10 Best ${typeText} in ${
          metaData.geo_text ? metaData.geo_text : "& Nearby"
        }`;
      }
    } catch (error: any) {
      throw error;
    }
  }

  getTableHeading(metaData: MetaData): string {
    try {
      let typeText = metaData.type_text;
      if (metaData.country?.length === 0) {
        if (metaData.area?.length !== 0) {
          return `Top 10 ${typeText} Near ${metaData.area}`;
        } else {
          return `Top 10 ${typeText} Near ${metaData.geo_text}`;
        }
      } else {
        return `Top 10 ${typeText} In ${metaData.geo_text}`;
      }
    } catch (error: any) {
      throw error;
    }
  }

  robots(
    customPage: Page | undefined,
    length: number | null,
    meta?: { page: number } | undefined
  ): string {
    if (config.env.node_env !== "production") {
      return "nofollow, noindex";
    }
    if (customPage?.meta_data?.robots) {
      return customPage.meta_data.robots;
    }
    if (meta && meta?.page > 1) {
      return "follow, noindex";
    }
    if (length === 0) {
      return "nofollow, noindex";
    }
    if (length && length < 5) {
      return "follow, noindex";
    }

    return "follow, index";
  }

  getListingPageDescription(
    customPage: Page | undefined,
    metaData: MetaData,
    pageType: string
  ): string {
    try {
      // In case of translated Pages
      if (customPage && customPage.meta_data?.description) {
        return customPage.meta_data.description;
      } else if (customPage?.description) {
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

  getListingPageTitle(_customPage: Page | undefined, metaData: MetaData) {
    // In case of translated Pages
    // if (customPage && customPage.meta_data.title) {
    //   return customPage.meta_data.title;
    // } else if (customPage && customPage.title) {
    //   return customPage.title;
    // }

    return `Best ${metaData.type_text} in ${
      metaData.geo_text ? metaData.geo_text : "& Nearby"
    } - Book Appointment Online | ClinicSpots`;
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
        const areaObj = await this.areaRepo.getAreaById(area.id);
        if (areaObj) {
          metaData.geo_text = `${areaObj.name}`;
          metaData.area = areaObj.name;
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

          this.utilityService.parseJSONFields(doctor);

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
            } ${doctor?.last_name || ""}`.trim(),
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
          const bioAttributeKeys = Object.keys(Modules);
          let randomKey;

          randomKey =
            bioAttributeKeys[
              Math.floor(Math.random() * bioAttributeKeys.length)
            ];

          const bioAttribute = Modules[randomKey];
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
    if (year && typeof year === "string") {
      const base64Year = year?.toString().substring(14);
      const numberYear = Buffer.from(base64Year, "base64").toString("ascii");
      return numberYear;
    } else {
      return year || "";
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
    facilities: { [key: string]: any }[],
    cityId?: number,
    area?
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
        if (cityId)
          facilities.sort((a, b) => {
            if (a.city_id === cityId) {
              return -1;
            }
            if (b.city_id === cityId) {
              return 1;
            }
            return 0;
          });
        if (area) {
          facilities.sort((a, b) => {
            if (a.area_id === area.id) {
              return -1;
            }
            if (b.area_id === area.id) {
              return 1;
            }
            return 0;
          });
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
            map_link: facility.google_map_link
              ? facility.google_map_link
              : facility?.latitude && facility?.longitude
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
            country_code: facility.country_code,
            calling_number: facility.calling_number,
            logo: facility.logo,
          };
        });
        return await Promise.all(result);
      }
    } catch (error: any) {
      throw error;
    }
  }

  async fetchSlugsForDoctor(doctorId: number): Promise<{ facilityIds: number[]; facilitySlugs: string[]; doctorSlug: string | null }> {
    try {
      console.log(`🔍 Fetching slugs for Doctor ID: ${doctorId}`);

      
      const doctorVisits = await this.doctorRepo.getDoctorVisits(doctorId);
      const facilityIds = doctorVisits.map(visit => visit.facility_id).filter(id => id); 
  
      console.log(`🏥 Valid Facility IDs for doctor ${doctorId}:`, facilityIds);

      let facilitySlugs: string[] = [];
      if (facilityIds.length > 0) {
        
        const slugs = await this.doctorRepo.getSlugsByFacilityIds(facilityIds);
        facilitySlugs = slugs.map(slugObj => slugObj.slug).filter(slug => slug); 
        console.log(`🏥 Facility Slugs for doctor ${doctorId}:`, facilitySlugs);
      } else {
        console.warn(`⚠️ No valid facility IDs found for doctor ${doctorId}.`);
      }

      const doctorSlugResult = await this.doctorRepo.getDoctorSlug(doctorId);
      const doctorSlug = doctorSlugResult.length > 0 ? doctorSlugResult[0].slug : null;

      console.log(`🩺 Doctor Slug for doctor ${doctorId}:`, doctorSlug);

      return { facilityIds, facilitySlugs, doctorSlug };
    } catch (error) {
      console.error(`❌ Error fetching facility/doctor slugs:`, error);
      return { facilityIds: [], facilitySlugs: [], doctorSlug: null };
    }
}

  async getDoctorBySlug(
    page: Page | undefined,
    xPublicUrl: string,
    doctorSlug: string,
    deviceType: string,
    langCode = "en",
    review_limit?: number,
    previousURL?: any,
    blog_limit?: number
  ) {
    try {
      let result;
      const doctor = await this.doctorRepo.getDoctorBySlug(doctorSlug);
      if (
        ["ar", "de", "ru", "tr", "bn", "hi", "fr", "es", "te", "ta"].includes(
          langCode
        )
      ) {
        const translation = await this.doctorRepo.getTranslatedDoctorById(
          doctor.id,
          langCode
        );
        result = translation?.translation;
        if (result) {
          result.is_translated = true;
          result.canonical_url = getCanonicalUrl(xPublicUrl, langCode);
        }
      }
      if (!result) {
        let redisKey = `${REDIS_KEYS.DOCTOR_PROFILE}:${ASSISTED_KEYS.DOCTOR_SLUG}:${doctorSlug}:${ASSISTED_KEYS.X_PUBLIC_URL}#${xPublicUrl}:${ASSISTED_KEYS.DEVICE_TYPE}#${deviceType}`;
        if (review_limit) {
          redisKey += `:${ASSISTED_KEYS.REVIEW_LIMIT}#${review_limit}`;
        }
        let reviews: any;
        let blogsReviewed: any;
        const cacheResults = await redisClient.get(redisKey);
        await this.utilityService.updateViewCountInRedisCache(
          doctor.id,
          ENTITY.DOCTOR,
          VIEWS_TYPE.VIEW,
          previousURL || xPublicUrl
        );
        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorBySlug.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorBySlug.name);
          let customPage = page;

          if (!doctor?.id) {
            throw new NotFound({ message: "Doctor not found or published" });
          }

          doctor.memberships = [...new Set(doctor.memberships)];
          doctor.emails = [...new Set(doctor.emails)];
          doctor.phones = [...new Set(doctor.phones)];
          doctor.facilitySlug = [...new Set(doctor.facilitySlug)];

          doctor.awards = _.uniqBy(
            Array.isArray(doctor?.awards) ? doctor?.awards : [],
            (obj: { name: string }) => obj.name
          );

          for (const award of doctor?.awards || []) {
            if (typeof award === "object" && award.year) {
              award.year = await this.convertYearToNumber(award.year);
            }
          }
          doctor.registrations = _.uniqBy(
            Array.isArray(doctor?.registrations) ? doctor?.registrations : [],
            (obj: { registration_number: string }) => obj.registration_number
          );

          for (const registration of doctor?.registrations || []) {
            if (
              typeof registration === "object" &&
              registration.year_registered
            ) {
              registration.year_registered = await this.convertYearToNumber(
                registration.year_registered
              );
            }
          }

          doctor.educations = _.uniqBy(
            Array.isArray(doctor?.educations) ? doctor?.educations : [],
            (obj: { course: string }) => obj.course
          );

          for (const education of doctor?.educations || []) {
            if (typeof education === "object" && education.graduation_year) {
              education.graduation_year = await this.convertYearToNumber(
                education.graduation_year
              );
            }
          }

          doctor.experience = _.uniqBy(
            Array.isArray(doctor?.experience) ? doctor?.experience : [],
            (obj: { organization: string }) => obj.organization
          );

          for (const experience of doctor?.experience || []) {
            if (typeof experience === "object") {
              experience.started_at = experience.started_at
                ? await this.convertYearToNumber(experience.started_at)
                : null;
              experience.ended_at = experience.ended_at
                ? await this.convertYearToNumber(experience.ended_at)
                : null;
            }
          }

          // Filter and get unique patient stories by title
          doctor.patientStories = _.uniqBy(
            Array.isArray(doctor?.patient_stories)
              ? doctor?.patient_stories
              : [],
            (story: { title: string; url: string; description: string }) =>
              story.title
          )
            .map((story) => {
              if (
                typeof story === "object" &&
                (story.url !== null ||
                  story.title !== null ||
                  story.description !== null)
              ) {
                return {
                  url: story.url,
                  title: story.title,
                  description: story.description,
                };
              }
              return null;
            })
            .filter((story) => story !== null); // Filter out null entries

          const specializations =
            await this.doctorRepo.getDoctorSpecializations(doctor?.id);
          
          const doctorShortBioContent = await this.profileEntitiesRepo.getProfileContent(
              "Doctor",
              doctor.id
            );
          
          const services = await this.doctorRepo.getDoctorServices(doctor?.id);
          reviews = await this.doctorRepo.getDoctorReviews(doctor?.id);
          blogsReviewed = await this.doctorRepo.getBlogsReviewedByDoctor(
            doctor?.id,
            blog_limit
          );
          const serializedDoctor: any = {
            id: doctor?.id,
            full_name: doctor?.middle_name
              ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name || ""}`.trim()
              : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name || ""}`.trim(),
            first_name: doctor?.first_name,
            last_name: doctor?.last_name,
            middle_name: doctor?.middle_name,
            title_name: doctor?.title_name,
            slug: doctorSlug,
            url: `/doctor/${doctorSlug}`,
            gender: doctor?.gender,
            bio:
              doctor.autogenerated_bio === 0
                ? doctor.bio
                : await this.getDoctorBioById(doctor.id),
            info: doctor?.info ? doctor?.info : null,
            doctorshortbiocontent: doctorShortBioContent?.pe_content || null,
            promotion: Boolean(doctor?.promotion),
            call_now_status: doctor?.call_now_status,
            book_appointment_status: doctor?.book_appointment_status,
            video_appointment_status: doctor?.video_appointment_status,
            website: doctor?.website,
            display_picture: doctor?.media
              ? {
                  url: getImageUrl(doctor.media, "doctor_profile", deviceType),
                  alt_text: `${doctor.first_name}'s logo`,
                }
              : {},
            calling_number: doctor?.phone || null,
            whatsapp_number: doctor?.whatsapp_number || null,
            patient_stories: doctor?.patientStories[0]?.url
              ? doctor?.patientStories
              : [],
            emails: doctor?.emails[0] || null,
            phones: doctor?.phones[0] || doctor?.phone || null,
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
            blogs_reviewed: await this.doctorRepo.getBlogsReviewedByDoctor(
              doctor?.id,
              blog_limit
            ),
            ratings: await this.getDoctorRatings(doctor?.id, doctor?.promotion),
            reviews:
              reviews && reviews?.length > 0 && review_limit
                ? reviews.slice(0, review_limit)
                : reviews && reviews?.length > 0
                ? reviews
                : null,
            youtube_profile_link: doctor?.youtube_profile_link,
            youtube_link: doctor?.youtube_link,
            gmb_review_url: doctor?.gmb_review_url,
            gmb_profile_url: doctor?.gmb_profile_url,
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

          const leadFormSource = await this.getLeadFormSource(
            serializedDoctor.specializations?.[0],
            serializedDoctor.services?.[0]
          );

          result = {
            doctor: serializedDoctor,
            facilities: docFacilities,
            title: this.getProfileTitle(customPage, serializedDoctor),
            description: this.getPageDescription(
              customPage,
              serializedDoctor,
              docFacilities?.[0]?.name
            ),
            canonical_url: getCanonicalUrl(xPublicUrl, langCode),
            lead_form_source: leadFormSource,
            keyword: customPage?.meta_data?.keywords
              ? customPage.meta_data.keywords.join()
              : "",
            robots: this.robots(
              customPage,
              review_limit && !blog_limit
                ? blogsReviewed.length
                : blog_limit && !review_limit
                ? reviews.length
                : 5
            ),
            contact_number: doctor?.promotion
              ? doctor?.phone
              : "+91-8451897419",
            breadcrumbs: this.getBreadcrumbs(serializedDoctor),
            internal_linkings: internalLinkings,
            faqs: doctorAutomatedFaqs,
            is_translated: await this.getIsDoctorTranslated(doctor?.id),
          };

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.TWO_DAYS,
          });

          // if ((await this.getIsDoctorTranslated(doctor.id)) === false) {
          //   await this.utilityService.insertUrlToTranslateInRedisCache(
          //     xPublicUrl,
          //     ENTITY.DOCTOR_PROFILE
          //   );
          // }
        }
      }
      return result;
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
      const redisKey = `${REDIS_KEYS.AUTOMATED_FAQS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorObj?.id}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.DOCTOR, this.getAutomatedFaqs.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.DOCTOR, this.getAutomatedFaqs.name);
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
              question: `Which hospitals/clinics does ${doctorObj?.full_name} visit?`,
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
        const docCountry = await this.cityRepo.getCountryByCityId(
          doctorObj?.city?.id
        );
        const feesFaqAnswer =
          docCountry?.id === COUNTRY_ID.INDIA
            ? await this.generateFeesData(doctorObj?.full_name, facilities)
            : null;

        feesFaqAnswer &&
        feesFaqAnswer.length > 0 &&
        docCountry?.id === COUNTRY_ID.INDIA
          ? result.data.push({
              question: `What are ${doctorObj?.full_name} consultation charges?`,
              answer: feesFaqAnswer,
            })
          : null;

        if (result)
          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        return result;
      }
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
      return `${full_name} is an active member of ${memberships[0]}.`;
    }
  }

  async generateFacilitiesData(full_name: string, facilities: Facility[]) {
    if (facilities.length === 1) {
      return `Patients seeking consultations and treatments from ${full_name} can conveniently visit ${facilities[0].name} to receive expert medical attention and personalized care.`;
    } else {
      const facilityNames = facilities.map((facility) => facility.name);
      const lastFacilityName = facilityNames.pop(); // Remove the last facility name

      return `Patients seeking consultations and treatments from ${full_name} can conveniently visit either ${facilityNames.join(
        ", "
      )} or ${lastFacilityName} to receive expert medical attention and personalized care.`;
    }
  }

  async generateFeesData(full_name: string, facilities: DoctorVisit[]) {
    const fees = facilities.map((facility) => facility?.fee);
    const doctorFees = fees.sort()[0];
    return doctorFees
      ? `${full_name} charges Rs. ${doctorFees} as a one-time consultation fee.`
      : "";
  }

  async generateServicesData(full_name: string, services: Service[]) {
    const serviceNames = services.map((service) => service.name);

    if (serviceNames.length > 1) {
      const lastSpecialization = serviceNames.pop();
      return `${full_name} provides various types of treatments, including ${serviceNames.join(
        ", "
      )}, and ${lastSpecialization}.`;
    } else {
      return `${full_name} provides various types of treatments related to ${serviceNames[0]}.`;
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
      return `${full_name} specializations include ${specializationNames.join(
        ", "
      )}, and ${lastSpecialization}.`;
    } else {
      return `${full_name} specializes in ${specializationNames[0]}.`;
    }
  }

  async generateAwardsData(full_name: string, awards: DoctorAward[]) {
    if (awards.length === 1) {
      const award = awards[0];
      return `${full_name} was awarded ${award.name} in ${award.year}.`;
    } else {
      let awardsString = `${full_name} was awarded`;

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
  }

  async generateEducationString(
    full_name: string,
    educations: DoctorEducation[]
  ) {
    let educationString = `${full_name} holds degrees like`;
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

  getProfileTitle(customPage: Page | undefined, serializedDoctor: LooseObject) {
    return customPage?.title
      ? customPage.title
      : serializedDoctor?.specializations?.length > 0
      ? `${serializedDoctor.full_name} - ${serializedDoctor.specializations[0].name} - Book Appointment Online, Fees, Reviews | ClinicSpots`
      : `${serializedDoctor.full_name} -  Book Appointment Online, Fees, Reviews | ClinicSpots`;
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
      let city: GetCityEntity = null;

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
            let areaIds: number[] = [];

            if (firstLevelAreaIds?.length > 0) {
              areaIds = [...firstLevelAreaIds];
              for (let i = 0; i < firstLevelAreaIds.length; i++) {
                let secondLevelAreaIds = await this.areaRepo.getNearByAreaIds(
                  firstLevelAreaIds[i]
                );
                if (secondLevelAreaIds) areaIds.push(...secondLevelAreaIds);
              }
            }

            areaIds = _.uniq(areaIds).splice(0, 30);
            city = await this.cityRepo.getCityById(countryOrCityId);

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

            city = await this.cityRepo.getCityById(countryOrCityId);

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
                  `${spec.name}s near ${city.name}`
                ] = `/${spec.slug}/${city.slug}`;
              }
            });
          }
        }

        result.label =
          specialization && city?.name
            ? `Top ${specialization.name}s near Areas of ${city.name}`
            : locationType === location.AREA && city?.name
            ? `Top Specialty Doctors near Areas of ${city.name}`
            : `Top Specialty Doctors near ${city?.name}`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorAnswers(
    page: Page | undefined,
    xPublicUrl: string,
    doctorSlug: string,
    deviceType: string
  ) {
    try {
      let customPage = page;
      let doctorAnswers: any;
      const doctor = await this.doctorRepo.getDoctorBySlug(doctorSlug);
      if (!doctor?.id) {
        throw new NotFound({ message: "Doctor not found or published" });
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
      doctorAnswers = await this.getAnswersOfDoctor(doctor?.id);
      let result: any = {
        id: doctor?.id,
        full_name: doctor?.middle_name
          ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name || ""}`
          : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name || ""}`,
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
              url: getImageUrl(doctor.media, "doctor_profile", deviceType),
              alt_text: `${doctor.first_name}'s logo`,
            }
          : {},
        calling_number: doctor?.phones[0] || null,
        emails: doctor?.emails[0] || null,
        phones: doctor?.phones[0] || null,
        answers: doctorAnswers,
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
        ratings: await this.getDoctorRatings(doctor?.id, doctor?.promotion),
      };

      const facilities = await this.getDoctorFacilities(
        doctor?.facilitySlug,
        doctor.id
      );

      const leadFormSource = await this.getLeadFormSource(
        result.specialization?.[0],
        result.service?.[0]
      );
      return {
        doctor: result,
        facilities: facilities,
        title: customPage?.title
          ? customPage.title
          : result?.specializations?.length > 0
          ? `${result?.full_name} - ${result?.specializations[0].name} in ${doctor?.city_name} | ClinicSpots`
          : `${result?.full_name} - ${doctor?.city_name} | ClinicSpots`,
        description: this.getPageDescription(
          customPage,
          result,
          facilities[0]?.name
        ),
        canonical_url: getCanonicalUrl(xPublicUrl),
        robots: this.robots(customPage, doctorAnswers.length),
        lead_form_source: leadFormSource,
        keyword: !customPage?.meta_data["keywords"]
          ? ""
          : customPage?.meta_data["keywords"].join(),
        contact_number: doctor?.promotion ? doctor?.phone : "+91-8451897419",
        breadcrumbs: this.getBreadcrumbs(result),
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
        ? (result.average_rating = 5.0)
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
          meta_text: {};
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
            title: string;
          }) => {
            let result = {
              body: "",
              answered_on: formatDate(new Date(answer?.updated_at)),
              question: {
                title: "",
                body: "",
                url: "",
                meta_text: {},
              },
            };

            result.body = answer?.answer;
            result.question.title = answer?.title;
            result.answered_on = formatDate(new Date(answer?.updated_at));
            result.question.body = answer?.question;
            result.question.url = `/question/${answer?.slug}`;
            result.question.meta_text = {
              age: answer?.patient_age || null,
              gender: answer?.patient_gender || null,
            };
            answersArr.push(result);
          }
        );
      }
      return answersArr;
    } catch (error: any) {
      throw error;
    }
  }

  getBreadcrumbs(doctor: LooseObject) {
    try {
      let breadcrumbs: LooseObject = { Home: "/", Doctors: "/doctor" };

      // if (doctor?.specializations && doctor?.specializations.length > 0) {
      //   breadcrumbs[
      //     doctor.specializations[0].name + " in " + doctor.city.name
      //   ] = "/" + doctor.specializations[0].slug + "/" + doctor.city.slug;
      //   breadcrumbs[doctor.full_name] = `/doctor/${doctor.slug}`;
      // } else {

      breadcrumbs[doctor.full_name] = `/doctor/${doctor.slug}`;
      // }

      return breadcrumbs;
    } catch (error: any) {
      throw error;
    }
  }

  async getLeadFormSource(spec: GetSpecEntity, service: GetServiceEntity) {
    try {
      let categoryId;
      if (spec?.id) {
        categoryId = (
          await this.specializationRepo.getCategoriesBySpecializationId(spec.id)
        )?.[0]?.id;
      } else if (service) {
        categoryId = (
          await this.serviceRepo.getCategoriesByServiceId(service.id)
        )?.[0]?.id;
      }

      return {
        category_id: categoryId || null,
        specialization_id: spec?.id || null,
        service_id: service?.id || null,
      };
    } catch (error: any) {
      throw error;
    }
  }

  getPageDescription(
    customPage: Page | undefined,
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
            if (facility && facility.id) {
              const facilityLogos = _.uniqBy(
                facility?.media,
                function (obj: { name: string; purpose: string }) {
                  return obj.name;
                }
              ).filter((obj) => {
                return obj.purpose === "logo";
              });

              visitingFacility.id = facility?.id;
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
              visitingFacility.calling_number =
                facility?.phone || facility?.emergency_number;
              visitingFacility.map_link =
                facility?.latitude && facility?.longitude
                  ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility?.latitude},${facility?.longitude}`
                  : null;
              visitingFacility.is_published =
                facility?.status_id === 1 ? true : false;

              visitingFacility.city = {
                name: facility?.city_name,
                slug: (await this.cityRepo.getCityById(facility?.city_id))
                  ?.slug,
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
                .innerJoin(
                  "doctor.slug",
                  "slug",
                  "slug.sluggable_type ='Doctor'"
                )
                .where("slug.sluggable_id = :docId", { docId })
                .andWhere("dv.facility_id = :facilityId", {
                  facilityId: facility?.id,
                })
                .getRawMany();
              doctorVisits.forEach((visit) =>
                this.utilityService.parseJSONFields(visit)
              );
              doctorVisits = doctorVisits.map((obj) => {
                return {
                  on_call: obj.on_call === 1 ? true : false,
                  visiting_hours: {
                    Mon: obj.visiting_hours?.display?.Mon,
                    Tue: obj.visiting_hours?.display?.Tue,
                    Wed: obj.visiting_hours?.display?.Wed,
                    Thu: obj.visiting_hours?.display?.Thu,
                    Fri: obj.visiting_hours?.display?.Fri,
                    Sat: obj.visiting_hours?.display?.Sat,
                    Sun: obj.visiting_hours?.display?.Sun,
                    ...obj.visiting_hours?.display,
                  },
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
              visitingFacility.rating =
                await this.facilityRepo.getFacilityRatings(facility?.id);
              visitingFacility.slots = {};
              if (facilitySlug === facSlugs.slice(0, 1)[0]) {
                visitingFacility.slots =
                  await this.utilityService.getFacilitySlots(
                    facility.id,
                    docId
                  );
              }
              if (Object.keys(visitingFacility.slots).length > 0) {
                visitingFacility.isSlotPresent = 1;
              } else {
                visitingFacility.isSlotPresent = 0;
              }

              result.push(visitingFacility);
            }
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

  async profileEntitiesShortContent(entityType: string, entityId: number) {
    try {
      if (!entityType || !entityId) {
        throw new Error("Entity type and entity ID are required");
      }
  
      const redisKey = `${REDIS_KEYS.PROFILE_ENTITIES}:${entityType}:${entityId}`;
      const cacheResults = await redisClient.get(redisKey);
  
      if (cacheResults) {
        logCacheHit(entityType, this.profileEntitiesShortContent.name);
        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(entityType, this.profileEntitiesShortContent.name);
  
        const profileContent = await this.profileEntitiesRepo.getProfileContent(
          entityType,
          entityId
        );
  
        if (!profileContent) {
          return { message: "No content found for the given entity" };
        }
  
        await redisClient.set(redisKey, JSON.stringify(profileContent), {
          EX: EXPIRY.FOURTEEN_DAYS,
        });
  
        return profileContent;
      }
    } catch (error: any) {
      throw new Error(`Error fetching profile entity content: ${error.message}`);
    }
  }

  async getDoctorAnalytics(
    doctorKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const doctor = await this.doctorRepo.getDoctorByUUIDKey(doctorKey);

      const doctorListedUrls = await this.doctorRepo.getDoctorListedUrls(
        doctor.doctor_id
      );

      let calls = 0;
      let enquiries = 0;
      let specializations: any;
      let facilities: any;
      let doctorImpressionCount: any;
      let productPageDoctorImpressionCount: any;
      let doctorViewCount: any;
      let productPageDoctorViewCount: any;
      let doctorTotalClicks: any;
      let productPageDoctorTotalClicks: any;
      let analytics: any;
      let customUrls: any;

      if (doctorListedUrls?.url && doctorListedUrls?.url?.length > 0) {
        let urls = doctorListedUrls.url;
        customUrls = urls;
        const urlPageMetaDto = new PageMetaDto({
          total: urls.length,
          pageOptionsDto,
        });
        urls = urls.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );
        analytics = await Promise.all(
          urls.map(async (url) => {
            const callNowClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "CALL_NOW",
                filteringObj,
                url
              )
            )?.length;

            const enquireNowClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "ENQUIRE_NOW",
                filteringObj,
                url
              )
            )?.length;

            const submitButtonClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "SUBMIT",
                filteringObj,
                url
              )
            )?.length;

            const profileViews =
              (
                await this.utilityRepo.getViewCount(
                  doctor.doctor_id,
                  ENTITY.DOCTOR,
                  VIEWS_TYPE.VIEW,
                  filteringObj,
                  url
                )
              ).view_count || 0;

            return {
              url,
              call_now_clicks: callNowClicks || 0,
              enquire_now_clicks: enquireNowClicks || 0,
              submit_button_clicks: submitButtonClicks || 0,
              profile_views: parseInt(profileViews as string, 10) || 0,
              total_clicks:
                (callNowClicks ? callNowClicks : 0) +
                  (enquireNowClicks ? enquireNowClicks : 0) +
                  (submitButtonClicks ? submitButtonClicks : 0) +
                  parseInt(profileViews as string, 10) || 0,
              impressions:
                parseInt(
                  (
                    await this.utilityRepo.getViewCount(
                      doctor.doctor_id,
                      ENTITY.DOCTOR,
                      VIEWS_TYPE.IMPRESSION,
                      filteringObj,
                      url
                    )
                  ).view_count as string,
                  10
                ) || 0,
            };
          })
        );

        analytics.forEach((data) => {
          calls += data.call_now_clicks;
          enquiries += data.enquire_now_clicks + data.submit_button_clicks;
        });
        analytics = new PageDto(analytics, urlPageMetaDto);
      }

      doctorViewCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageDoctorViewCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      doctorImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageDoctorImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      doctorTotalClicks = (
        await this.doctorRepo.getDoctorActionables(
          doctor.doctor_id,
          null,
          filteringObj,
          null
        )
      )?.length;

      productPageDoctorTotalClicks = (
        await this.doctorRepo.getDoctorActionables(
          doctor.doctor_id,
          null,
          filteringObj,
          null,
          customUrls
        )
      )?.length;

      facilities = await Promise.all(
        doctor.facilities.map(async (facility) => {
          const facilityViewCount =
            (
              await this.utilityRepo.getViewCount(
                facility.id,
                ENTITY.FACILITY,
                VIEWS_TYPE.VIEW,
                filteringObj,
                null
              )
            ).view_count || 0;

          const facilityImpressionCount =
            (
              await this.utilityRepo.getViewCount(
                facility.id,
                ENTITY.FACILITY,
                VIEWS_TYPE.IMPRESSION,
                filteringObj,
                null
              )
            ).view_count || 0;

          const callNowClicks =
            (
              await this.facilityRepo.getFacilityActionables(
                facility.id,
                "CALL_NOW",
                filteringObj
              )
            )?.length || 0;

          const enquireNowClicks =
            (
              await this.facilityRepo.getFacilityActionables(
                facility.id,
                "ENQUIRE_NOW",
                filteringObj
              )
            )?.length || 0;

          const submitButtonClicks =
            (
              await this.facilityRepo.getFacilityActionables(
                facility.id,
                "SUBMIT",
                filteringObj
              )
            )?.length || 0;

          return {
            ...facility,
            total_clicks:
              parseInt(facilityViewCount as string, 10) +
                callNowClicks +
                enquireNowClicks +
                submitButtonClicks || 0,
            profile_views: parseInt(facilityViewCount as string, 10) || 0,
            impressions: parseInt(facilityImpressionCount as string, 10) || 0,
            calls: callNowClicks || 0,
            enquiries: enquireNowClicks + submitButtonClicks || 0,
          };
        })
      );

      const doctorSpecializations =
        await this.doctorRepo.getDoctorSpecializations(doctor.doctor_id);

      specializations = doctorSpecializations.map((specialization) => {
        return specialization?.name;
      });

      return {
        id: doctor.doctor_id,
        full_name:
          `${doctor.doctor_first_name} ${doctor.doctor_last_name}`.trim(),
        display_picture: doctor?.media
          ? {
              url: getImageUrl(doctor.media, "doctor_profile_mobile"),
              alt_text: `${doctor.doctor_first_name}'s logo`,
            }
          : {},
        city_name: doctor.city_name,
        specializations:
          specializations?.filter((value) => value !== null) || [],
        total_clicks:
          doctorTotalClicks + parseInt(doctorViewCount as string, 10) || 0,
        product_page_total_clicks:
          productPageDoctorTotalClicks +
            parseInt(productPageDoctorViewCount as string, 10) || 0,
        profile_views: parseInt(doctorViewCount as string, 10) || 0,
        product_page_profile_views:
          parseInt(productPageDoctorViewCount as string, 10) || 0,
        impressions: parseInt(doctorImpressionCount as string, 10) || 0,
        product_page_impressions:
          parseInt(productPageDoctorImpressionCount as string, 10) || 0,
        calls: calls || 0,
        enquiries: enquiries || 0,
        url: analytics || [],
        facilities: facilities || [],
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorLeadDistribution(
    doctorKey: string,
    filteringObj: FilteringObj | undefined,
    pageOptionsDto: PageOptionsDto | undefined
  ) {
    try {
      const doctor = await this.doctorRepo.getDoctorByUUIDKey(doctorKey);
      const doctorListedUrls = await this.doctorRepo.getDoctorListedUrls(
        doctor.doctor_id
      );

      let leads: any;

      if (doctorListedUrls?.url && doctorListedUrls?.url?.length > 0) {
        const doctorUrls = doctorListedUrls.url;
        leads = await this.getDoctorLeads(
          doctorUrls,
          filteringObj,
          doctor,
          pageOptionsDto
        );
      }
      //   leads.sort(
      //     (a, b) =>
      //       new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      //   );
      //   const pageMetaDto = new PageMetaDto({
      //     total: leads.length,
      //     pageOptionsDto,
      //   });
      //   leads = leads.slice(
      //     pageOptionsDto.skip,
      //     pageOptionsDto.skip + pageOptionsDto.perPage
      //   );
      //   leads = new PageDto(leads, pageMetaDto);
      // }
      return leads;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorLeads(
    urls: string[],
    filteringObj?: FilteringObj,
    doctorObj?,
    pageOptionsDto?: PageOptionsDto
  ) {
    try {
      //const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
      urls = urls.filter((url) => {
        return url.indexOf("-redirected") === -1;
      });
      newUrls.push(`/${doctorObj?.slug}`);

      for (const url of urls) {
        newUrls.push(url);
        //Reduce the url into objects containing slug objects
        const segments: string[] = url.replace(/^\/|\/$/g, "").split("/");
        let slug: GetSlugEntity[] = [];
        for (const segment of segments) {
          slug.push(await this.slugRepo.getEntityBySlug(segment));
        }
        let parseUrl = slug;
        parseUrl = parseUrl.filter((item) => item !== null);

        // Make params object from the url
        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          if (
            item?.sluggable_type ===
              _.startCase(ENTITY.SPECIALIZATION.toLowerCase()) ||
            item?.sluggable_type === _.startCase(ENTITY.SERVICE.toLowerCase())
          ) {
            result.specialization_or_service = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.CITY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.COUNTRY.toLowerCase())
          ) {
            result.country_or_city = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          }
          return result;
        }, {});

        const { pageType, specialization, service } =
          await this.validatePageSlugs.execute(
            url,
            resultObject,
            validationRulesDoctorListing()
          );

        const categories = specialization
          ? await this.specializationRepo.getCategoriesBySpecializationId(
              specialization?.sluggable_id
            )
          : await this.serviceRepo.getCategoriesByServiceId(
              service?.sluggable_id
            );

        if (categories.length > 0) {
          const hospitalListingUrls = categories.map((category) => {
            return `/hospitals/${category?.slug}/${doctorObj?.city_slug}`;
          });

          newUrls.push(...hospitalListingUrls);
        }

        categoryIds = categories.map((category) => {
          return category?.id;
        });
        //* If area page then append nearby areas to the urls to find the leads
        if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          ].includes(pageType)
        ) {
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );

          const constructNearbyAreaUrl = (parentUrl, areaObject) => {
            return `${parentUrl}/${areaObject?.slug}`;
          };

          const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
            constructNearbyAreaUrl(
              parseUrl?.find((url) => {
                return url?.sluggable_type === "City";
              })?.slug,
              areaObject
            )
          );

          if (categoryIds) {
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );

              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];

            const allPairs: any = [];
            specializationsAndServices.forEach((specialty) => {
              cityAndNearByAreaUrls.forEach((city) => {
                allPairs.push(`/${specialty?.slug}/${city}`);
              });
            });
            newUrls.push(url, ...allPairs);
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds) {
            const cityUrl = `${
              parseUrl?.filter((url) => {
                return url?.sluggable_type === "City";
              })[0]?.slug
            }`;
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );
              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];
            const specServicesUrls = specializationsAndServices.map(
              (entity) => {
                return `/${entity?.slug}/${cityUrl}`;
              }
            );
            newUrls.push(...specServicesUrls);
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds) {
            let specializationsAndServices: GetSpecEntity[] = [];
            for (let i = 0; i < categoryIds.length; i++) {
              const spec =
                await this.categoryRepo.getSpecializationsByCategoryId(
                  categoryIds[i]
                );
              const services = await this.categoryRepo.getServicesByCategoryId(
                categoryIds[i]
              );

              specializationsAndServices.push(...spec, ...services);
            }
            specializationsAndServices = [
              ...new Set(specializationsAndServices),
            ];

            const allPairs: any = [];
            specializationsAndServices.forEach((specialty) => {
              allPairs.push(`/${specialty?.slug}/india`);
            });
            newUrls.push(...allPairs);
          }
        }
      }

      newUrls = [...new Set(newUrls)];
      newUrls.push(`/${doctorObj?.slug}`);

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        pageOptionsDto,
        filteringObj,
        doctorObj?.doctor_full_name
      );
      //leads.push(...urlLeads);

      // Use a Map to ensure unique leads by id and to store the latest created_at date for each id
      // const leadsMap: Map<number, any> = new Map();
      // for (const lead of leads) {
      //   if (
      //     !leadsMap.has(lead.id) ||
      //     new Date(lead.created_at) > new Date(leadsMap.get(lead.id).created_at)
      //   ) {
      //     leadsMap.set(lead.id, lead);
      //   }
      // }

      // Convert the Map to an array and sort by created_at in descending order
      // const sortedUniqueLeads = Array.from(leadsMap.values()).sort(
      //   (a, b) =>
      //     new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      // );
      return urlLeads;
    } catch (err: any) {
      throw err;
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
        let tomorrowDay = days[(todayDate.getDay() + 1) % 7];

        let flag: boolean = false;

        if (visiting_hours.available[todayDay]) {
          result = {
            message: "Available Today",
          };
          flag = true;
        } else if (visiting_hours.available[tomorrowDay] && !flag) {
          result = {
            message: "Available Tomorrow",
          };
        } else if (!flag) {
          let daysNew = [];
          daysNew = daysNew.concat(
            days.slice(todayDate.getDay() + 2, days.length),
            days.slice(0, todayDate.getDay())
          );

          for (const element of daysNew) {
            if (visiting_hours.available[element]) {
              result = {
                message: `Next available - ${element}`,
              };
              break;
            }
          }
        }
      }
      if (Object.keys(result).length === 0) {
        return null;
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getDoctorActivity(body: any, filteringObj: FilteringObj) {
    try {
      let activityBreakdown: any = {};
      let totalReviewCount: number = 0;
      let totalAnswerCount: number = 0;
      let startDate = filteringObj.start_date
        ? moment(filteringObj.start_date)
        : moment().startOf("month");
      let daysInMonth =
        moment() >= moment(startDate).endOf("month")
          ? moment(startDate).daysInMonth()
          : moment().date();
      let dates: any[] = [];
      for (let i = 0; i < daysInMonth; i++) {
        dates.push(startDate.clone().add(i, "days").format("YYYY-MM-DD"));
      }
      for (let j = 0; j < dates.length; j++) {
        let doctorActivity = await this.doctorRepo.getSalesEmpDoctorActivity(
          body.doctor_profile_ids,
          dates[j]
        );
        doctorActivity = doctorActivity?.map((activity) => {
          activity.answer_count = parseInt(activity.answer_count as string, 10);
          activity.review_count = parseInt(activity.review_count as string, 10);
          if (activity.answer_count !== 0 || activity.review_count !== 0) {
            totalAnswerCount += parseInt(activity.answer_count as string, 10);
            totalReviewCount += parseInt(activity.review_count as string, 10);
            return activity;
          }
        });
        doctorActivity = doctorActivity?.filter((activity) => {
          return activity !== undefined;
        });
        activityBreakdown[dates[j]] = doctorActivity;
      }
      return {
        activity_breakdown: activityBreakdown,
        total_answers: totalAnswerCount,
        total_reviews: totalReviewCount,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getIsDoctorTranslated(doctorId: number | undefined) {
    try {
      if (doctorId) {
        const doctor = await freegetQueryManager()
          .createQueryBuilder(
            DoctorProfileTranslation,
            "doctorProfileTranslation"
          )
          .select("doctorProfileTranslation.id AS id")
          .where(
            "doctorProfileTranslation.translatable_id = :doctorId AND doctorProfileTranslation.translatable_type = 'Doctor'",
            { doctorId }
          )
          .getRawOne();

        if (doctor) {
          return true;
        } else {
          return false;
        }
      } else {
        return false;
      }
    } catch (error) {
      throw error;
    }
  }

  async getBookAppointmentPage(
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      let doctors: any = await this.utilityRepository.getBookAppointmentPage(
        filteringObj,
        pageOptionsDto
      );
      doctors = await Promise.all(
        doctors.data.map(async (doctor) => {
          doctor.educationsArr = [...new Set(doctor.educationsArr)];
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
              google_map_link: string;
              fee: number;
              on_call: boolean;
              city_name: string;
              visiting_hours: string;
              calling_number: string;
              logo: any;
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
              google_map_link: facility.google_map_link,
              fee: facility.fee,
              on_call: facility.on_call,
              visiting_hours: facility.visiting_hours,
              calling_number: facility.calling_number,
            };
          });
          doctor.facilities = doctor?.facilities.filter(
            (facility: { id: number }) => facility.id != null
          );
          doctor.facilities = await Promise.all(
            doctor.facilities.map(async (facility) => {
              const facilityMedia = (
                await this.utilityRepository.getMediaByEntity(
                  facility.id,
                  REVIEW_ENTITY_TYPE.FACILITY,
                  "logo"
                )
              )?.media;
              facility.logo = {
                url: getImageUrl(facilityMedia),
                alt_text: `${facility.name}'s logo`,
              };
              const area = await this.areaRepo.getAreaById(facility.area_id);
              return {
                id: facility.id,
                name: facility.name,
                slug: facility.slug,
                url:
                  facility.type && facility.slug && facility.status_id === 1
                    ? `/${_.lowerCase(facility.type)}/${facility.slug}`
                    : null,
                fee: facility.fee,
                map_link: facility.google_map_link
                  ? facility.google_map_link
                  : facility?.latitude && facility?.longitude
                  ? `https://www.google.com/maps?sadd=My+Location&dadd=${facility?.latitude},${facility?.longitude}`
                  : null,
                city: {
                  id: facility.city_id,
                  name: facility.city_name,
                  slug: (await this.cityRepo.getCityById(facility.city_id))
                    ?.slug,
                },
                area: {
                  id: facility.area_id,
                  name: area?.name,
                  slug: area?.slug,
                },
                on_call: facility.on_call,
                availability:
                  this.getAvailabilityAttribute(facility?.visiting_hours) ||
                  null,
                calling_number: facility.calling_number,
                logo: facility.logo,
              };
            })
          );

          const rating: {
            average_rating: number;
            rating_count: number;
          } = await this.getDoctorRatings(
            doctor?.id,
            Boolean(doctor?.promotion)
          );

          const dates = [
            moment().subtract(1, "months").toISOString().slice(0, 10),
            moment().subtract(2, "months").toISOString().slice(0, 10),
            moment().subtract(3, "months").toISOString().slice(0, 10),
          ];
          let totalViews = 0;
          for (const date of dates) {
            const views =
              (
                await this.utilityRepository.getViewCount(
                  doctor.id,
                  ENTITY.DOCTOR,
                  VIEWS_TYPE.VIEW,
                  {
                    date,
                  },
                  null
                )
              ).view_count || 0;
            totalViews = totalViews + parseInt(views, 10);
          }
          return {
            id: doctor.id,
            full_name: doctor?.middle_name
              ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
              : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
            slug: doctor?.doctorSlug,
            city: { id: doctor?.city_id, name: doctor?.city_name },
            url: `/doctor/${doctor?.doctorSlug}`,
            gender: doctor?.gender,
            promotion: Boolean(doctor?.promotion),
            verified: doctor?.verified_at ? true : false,
            popular: totalViews >= 100 ? true : false,
            call_now_status: doctor?.call_now_status,
            book_appointment_status: doctor?.book_appointment_status,
            video_appointment_status: doctor?.video_appointment_status,
            website: doctor?.website,
            display_picture: doctor?.media
              ? {
                  url: getImageUrl(doctor.media),
                  alt_text: `${doctor.first_name}'s logo`,
                }
              : {},
            calling_number: doctor?.phone || doctor?.docPhone || null,
            whatsapp_number: doctor?.whatsapp_number || null,
            emails: doctor?.email || null,
            experience: this.getDoctorExperience(doctor?.start_year),
            specializations: await this.fetchDoctorSpecializations(doctor.id),
            ratings: rating,
            facilities: doctor.facilities,
          };
        })
      );
      return doctors;
    } catch (err: any) {
      throw err;
    }
  }

  async getIframe(key: string) {
    try {
      const doctor = await this.doctorRepo.getDoctorByUUIDKey(key);
      const answers: any = await this.getAnswersOfDoctor(doctor.doctor_id, 10);
      const result = answers.map((answer) => {
        return {
          question: answer.question.body,
          patient_age: answer.question.meta_text?.age,
          patient_gender: answer.question.meta_text?.gender,
          answer: answer.body,
          answered_on: answer.answered_on,
          url: `https:\/\/www.clinicspots.com${answer.question.url}`,
        };
      });
      return {
        answers: {
          data: result,
          view_more: {
            label: "View More Answers",
            url: `https:\/\/www.clinicspots.com\/doctor\/${doctor.slug}\/questions`,
          },
        },
      };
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
    return this.doctorRepo.getListingPages(doctorId);
  }

  async getDoctorByPhoneNumber(phone: string) {
    return await this.doctorRepo.getDoctorByPhoneNumber(phone);
  }

  async getDoctorByEmail(email: string) {
    return await this.doctorRepo.getDoctorByEmail(email);
}


  public async getCustomDoctorDetailsById(doctorId: number, review_limit: number = 10) {
    try {
      let customPage: Page | undefined = undefined;
        if (!doctorId) throw new Error("Doctor ID not provided");

        let redisKey = `${REDIS_KEYS.DOCTOR_PROFILE}:BY_ID:${doctorId}`;
        if (review_limit) {
            redisKey += `:reviewLimit#${review_limit}`;
        }

        
        const cacheResults = await redisClient.get(redisKey);
        if (cacheResults) {
            logCacheHit(ENTITY.DOCTOR, this.getCustomDoctorDetailsById.name);
            return JSON.parse(cacheResults);
        }
        logCacheMiss(ENTITY.DOCTOR, this.getCustomDoctorDetailsById.name);

        
        const doctorRecord = await this.doctorRepo.getCustomDoctorDetailsById(doctorId);
        
        if (!doctorRecord || !doctorRecord.doctor || !doctorRecord.doctor.id) {
            throw new NotFound({ message: "Doctor not found or unpublished" });
        }

        let doctor = { ...doctorRecord.doctor };

        
        doctor.memberships = _.uniq(doctor.memberships || []);
        doctor.emails = _.uniq(doctor.emails || []);
        doctor.phones = _.uniq(doctor.phones || []);
        doctor.facilitySlug = _.uniq(doctor.facilitySlug || []);

        
        doctor.awards = _.uniqBy(doctor.awards || [], (a: { name: string }) => a.name);
        for (const award of doctor.awards || []) {
          if (award && award.year) {
            award.year = this.convertYearToNumber(award.year);
          }
        }

        // unify/clean registrations
        doctor.registrations = _.uniqBy(doctor.registrations || [], (r: { registration_number: string }) => r.registration_number);
        for (const reg of doctor.registrations || []) {
          if (reg && reg.year_registered) {
            reg.year_registered = this.convertYearToNumber(reg.year_registered);
          }
        }

        // unify/clean educations
        doctor.educations = _.uniqBy(doctor.educations || [], (e: DoctorEducation) => e.course);
        for (const edu of doctor.educations || []) {
          if (edu && edu.graduation_year) {
            edu.graduation_year = this.convertYearToNumber(edu.graduation_year);
          }
        }

        // unify/clean experiences
        doctor.experience = _.uniqBy(doctor.experience || [], (ex: { organization: string }) => ex.organization);
        for (const ex of doctor.experience || []) {
          if (ex) {
            ex.started_at = ex.started_at ? this.convertYearToNumber(ex.started_at) : null;
            ex.ended_at = ex.ended_at ? this.convertYearToNumber(ex.ended_at) : null;
          }
        }

    

        const specializations = await this.doctorRepo.getDoctorSpecializations(doctorId);
        const services = await this.doctorRepo.getDoctorServices(doctorId);
        const reviews = await this.doctorRepo.getDoctorReviews(doctorId);
        const blogsReviewed = await this.doctorRepo.getBlogsReviewedByDoctor(doctorId, 4); // or any limit you want

        const serializedDoctor: any = {
          id: doctor.id,
          full_name: doctor.middle_name
            ? `${doctor.title_name} ${doctor.first_name} ${doctor.middle_name} ${doctor.last_name || ""}`.trim()
            : `${doctor.title_name} ${doctor.first_name} ${doctor.last_name || ""}`.trim(),
          first_name: doctor.first_name,
          middle_name: doctor.middle_name,
          last_name: doctor.last_name,
          title_name: doctor.title_name,
          slug: doctor.slug, // from your DB column if any
          url: `/doctor/${doctor.slug}`, // or however you form it
          gender: doctor.gender,
          bio: doctor.autogenerated_bio === 0 ? doctor.bio : await this.getDoctorBioById(doctor.id),
          info: doctor.info || null,
          promotion: !!doctor.promotion,
          call_now_status: doctor.call_now_status,
          book_appointment_status: doctor.book_appointment_status,
          video_appointment_status: doctor.video_appointment_status,
          is_connected: doctor.is_connected,
          website: doctor.website,
          display_picture: doctor.media
            ? {
                url: getImageUrl(doctor.media, "doctor_profile", "desktop"), // fallback
                alt_text: `${doctor.first_name}'s logo`,
              }
            : {},
          calling_number: doctor.phone || null,
          whatsapp_number: doctor.whatsapp_number || null,
          patient_stories: doctor.patientStories || [],
          emails: doctor.emails?.[0] || null,
          phones: doctor.phones?.[0] || doctor.phone || null,
          // answers: await this.getAnswersOfDoctor(doctor.id, 10),
          memberships: doctor.memberships?.length ? doctor.memberships : [],
          awards: doctor.awards?.length ? doctor.awards : [],
          registrations: doctor.registrations?.length ? doctor.registrations : [],
          citations: await this.getDoctorCitations(doctor.id),
          city: {
            id: doctor.city_id,
            name: doctor.city_name,
            slug: doctor.city_slug,
          },
          educations: doctor.educations?.length ? doctor.educations : [],
          experience: this.getDoctorExperience(doctor.start_year),
          experiences: doctor.experience?.length ? doctor.experience : [],
          specializations,
          services,
          blogs_reviewed: blogsReviewed,
          ratings: await this.getDoctorRatings(doctor.id, doctor.promotion),
          reviews: reviews?.length
            ? review_limit
              ? reviews.slice(0, review_limit)
              : reviews
            : null,
          youtube_profile_link: doctor.youtube_profile_link,
          youtube_link: doctor.youtube_link,
          gmb_review_url: doctor.gmb_review_url,
          gmb_profile_url: doctor.gmb_profile_url,
        };

        const docFacilities = await this.getDoctorFacilities(doctor.facilitySlug, doctor.id);

        const result = {
          doctor: serializedDoctor,
          facilities: docFacilities,
          title: this.getProfileTitle(customPage, serializedDoctor),
          description: this.getPageDescription(
            customPage,
            serializedDoctor,
            docFacilities?.[0]?.name
          ),
          // canonical_url, lead_form_source, robots, breadcrumbs, etc. if needed:
          canonical_url: "", // if you skip xPublicUrl
          keyword: "",
          robots: "index,follow",
          contact_number: doctor.promotion ? doctor.phone : "+91-8451897419",
          // internal_linkings,
          // faqs: doctorAutomatedFaqs,
          // is_translated: ...
        };

        await redisClient.set(redisKey, JSON.stringify(result), { EX: EXPIRY.TWO_DAYS });

        return result;
      } catch (error: any) {
        throw error;
      }
    }

  async getDoctorAnalyticsById(
    doctorId: number,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      // Get the widget key for the doctor
      const doctorWidgetKey = await this.doctorRepo.getDoctorUUIDKeyById(doctorId);
      
      if (!doctorWidgetKey || !doctorWidgetKey.widgetKey) {
        throw new Error("Doctor widget key not found");
      }

      // Use the existing method with the widget key
      return await this.getDoctorAnalytics(
        doctorWidgetKey.widgetKey,
        filteringObj,
        pageOptionsDto
      );
    } catch (error: any) {
      throw error;
    }
  }

}

export default DoctorService;
