import _ from "lodash";
import {
  City,
  Question,
  Service,
  Slug,
  Specialization,
  Tag,
  Media,
} from "../entity";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageOptionsDto } from "../dtos";
import { getCanonicalUrl } from "../utils/canonical.util";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import LooseObject from "../types/LooseObject";
import { NotFound } from "../exceptions";

class PatientStoryService {
  protected patientStoryRepository = container.cradle.patientStoryRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected facilityService = container.cradle.facilityService;
  protected countryRepo = container.cradle.countryRepository;
  protected costRepo = container.cradle.costRepository;
  protected cityRepo = container.cradle.cityRepository;
  protected locationRepo = container.cradle.locationRepo;

  async patientStoryListing(
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const monthNames: string[] = [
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
      const patientStoryList =
        await this.patientStoryRepository.getPatientStoryListing(
          pageOptionsDto
        );

      if (patientStoryList)
        patientStoryList.data.map((patientStory: any) => {
          const createdAt = new Date(patientStory?.created_at);
          if (createdAt.getDate() === 1)
            patientStory.created_at = `${createdAt.getDate()}st, ${
              monthNames[createdAt.getMonth()]
            }'${createdAt.getFullYear() % 100}`;
          else if (createdAt.getDate() === 2)
            patientStory.created_at = `${createdAt.getDate()}nd, ${
              monthNames[createdAt.getMonth()]
            }'${createdAt.getFullYear() % 100}`;
          else if (createdAt.getDate() === 3)
            patientStory.created_at = `${createdAt.getDate()}rd, ${
              monthNames[createdAt.getMonth()]
            }'${createdAt.getFullYear() % 100}`;
          else
            patientStory.created_at = `${createdAt.getDate()}th, ${
              monthNames[createdAt.getMonth()]
            }'${createdAt.getFullYear() % 100}`;
          patientStory.banner = patientStory?.banner
            ? {
                url: getImageUrl(patientStory.banner),
                alt_text: `Patient Story Banner Image`,
              }
            : {
                url: null,
                alt_text: `Patient Story Banner Image`,
              };
        });
      return {
        patientStories: patientStoryList,
        title:
          "Patient Stories: Success stories of patients that inspire others",
        description:
          "Read these powerful and inspirational success stories of patients who have walked through our doors worldwide and pursued medical treatment in India through Clinicspot's assistance.",
        canonical_url: getCanonicalUrl(xPublicUrl),
        lead_form_source: {
          source: "patientstories",
          service: null,
          specialization: null,
        },
        page_heading:
          "Patient Stories: Success stories of patients that inspire others",
        page_description:
          "Read these powerful and inspirational success stories of patients who have walked through our doors worldwide and pursued medical treatment in India through Clinicspot's assistance.",
        breadcrumbs: {
          Home: "/",
          "Patient Stories": "/patient-stories",
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async patientStoryPage(xPublicUrl: string, patientStorySlug: string) {
    try {
      const patientStory =
        await this.patientStoryRepository.getPatientStoryBySlug(
          patientStorySlug
        );

      if (!patientStory.id) {
        throw new NotFound({ message: "Patient Story not found" });
      }

      patientStory.category_ids = [
        ...new Set(_.map(patientStory?.CATEGORY, "id")),
      ];

      const internalLinkings = await Promise.all([
        this.getRelatedPatientStories(
          patientStory.id,
          patientStory.category_ids
        ),
        this.getHospitalLinks(patientStory.category_ids),
        this.getDoctorLinks(patientStory.category_ids),
      ]);

      let story = {
        title: patientStory?.title,
        slug: patientStory?.slug || null,
        url: `/patient-story/${patientStory?.slug}`,
        description: patientStory?.description,
        last_edit: this.getLastEditAttribute(
          patientStory?.updated_at,
          patientStory?.created_at
        ),
        banner: patientStory?.banner_name
          ? {
              url: getImageUrl(patientStory.banner_name) || null,
              alt_text: `Patient Story Banner Image`,
            }
          : {
              url: null,
              alt_text: `Patient Story Banner Image`,
            },
        author: {
          full_name: `${patientStory?.author.first_name} ${patientStory?.author.last_name}`,
          title: patientStory?.author.title,
          type: patientStory?.author_type,
        },
        body: patientStory?.body,
        facility: {
          name: patientStory?.facility?.name,
          type: patientStory?.facility?.type,
          slug: patientStory?.facility?.slug,
          url: `/hospital/${patientStory?.facility?.slug}`,
          about: patientStory?.facility?.about,
          full_address:
            patientStory?.facility?.address_line +
            ", " +
            patientStory?.facility?.additional_address_line +
            ", " +
            patientStory?.facility?.landmark,
          established_in: patientStory?.facility?.established_in,
          city: patientStory?.facility?.city,
          area: patientStory?.facility?.area,
        },
        doctor: {
          full_name: patientStory?.doctor?.first_name
            ? `${patientStory?.doctor?.first_name} ${patientStory?.doctor?.last_name}`
            : null,
          slug: patientStory?.doctor?.slug,
          url: `/doctor/${patientStory?.doctor?.slug}`,
          gender: patientStory?.doctor?.gender,
          experience: `${
            new Date().getFullYear() - patientStory?.doctor?.start_year
          } years of experience`,
          display_picture: patientStory?.doctor?.doctor_image?.name
            ? {
                url: getImageUrl(
                  patientStory.doctor.doctor_image.name,
                  "display_picture"
                ),
                alt_text: `${patientStory?.doctor?.first_name}'s image`,
              }
            : null,
        },
      };

      return {
        patientStory: story,
        title: patientStory?.title,
        description: patientStory?.description,
        keywords: "",
        canonical_url: getCanonicalUrl(xPublicUrl),
        internal_linkings: internalLinkings,
        breadcrumbs: {
          Home: "/",
          "Patient Stories": "/patient-stories",
          [patientStory?.title]: xPublicUrl,
        },
        lead_form_source: {
          category_id: patientStory.category_ids[0] || null,
        },
      };
    } catch (error) {
      throw error;
    }
  }

  async getDoctorLinks(categoryIds: number[]) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.PATIENT_STORIES_INTERNAL_LINKINGS}:${ASSISTED_KEYS.DOCTOR_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.PATIENT_STORY, this.getDoctorLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.PATIENT_STORY, this.getDoctorLinks.name);
        }

        const specializations =
          await this.categoryRepo.getSpecializationsByCategoryId(
            categoryIds[0]
          );

        let index = 0;

        while (true) {
          const spec = specializations?.[index];

          if (spec) {
            const topCities =
              await this.countryRepo.getTopCitiesHavingDoctorsByCountryId(
                COUNTRY_ID.INDIA,
                null,
                spec.id
              );

            for (let index = 0; index < topCities.length; index++) {
              const city = topCities[index];
              if (city)
                result.links[
                  `${spec.name} in ${_.capitalize(city.name)}`
                ] = `/${spec.slug}/${city.slug}`;

              if (Object.keys(result.links).length >= 10) break;
            }

            if (Object.keys(result.links).length >= 10) break;

            index++;
          } else {
            break;
          }
        }

        result.label = `Top ${
          Object.keys(result.links).length
        } Related Category Doctors in Cities`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getHospitalLinks(categoryIds: number[]) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (categoryIds.length > 0) {
        const redisKey = `${REDIS_KEYS.PATIENT_STORIES_INTERNAL_LINKINGS}:${ASSISTED_KEYS.HOSPITAL_LINKS}:${ASSISTED_KEYS.CATEGORY_IDS}#${categoryIds}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.PATIENT_STORY, this.getHospitalLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.PATIENT_STORY, this.getHospitalLinks.name);
        }

        const category = await this.categoryRepo.getCategoryById(
          categoryIds[0]
        );

        const topCities =
          await this.countryRepo.getTopCitiesHavingFacilitiesByCountryId(
            FACILITY_TYPE.HOSPITAL,
            COUNTRY_ID.INDIA, // default to India for now
            category?.id
          );

        if (topCities.length > 0) {
          for (let i = 0; i < topCities.length; i++) {
            const city = topCities[i];

            if (category?.id && city?.id) {
              result.links[
                `${category.name} Hospitals in ${_.capitalize(city.name)}`
              ] = `/hospitals/${category.slug}/${city.slug}`;
            }
          }
        }

        result.label = `Top ${
          Object.keys(result.links).length
        } Related Category Hospitals in Cities`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedPatientStories(id: number, categoryIds: number[]) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      let patientStories =
        await this.categoryRepo.getPatientStoriesByCategoryIds(categoryIds);

      patientStories = patientStories.filter((story) => story?.id !== id);
      patientStories.forEach((patientStory) => {
        if (patientStory) result.links[patientStory.title] = patientStory.url;
      });

      result.label = `Top ${
        Object.keys(result.links).length
      } Related Patient Stories`;

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getLocationBasedHospitalLinks(categoryIds: number[]) {
    try {
      const categoryObj = await this.categoryRepo.getCategoryById(
        categoryIds[0]
      );

      return {
        label: "Other Searched Cities",
        links: {
          [`${categoryObj?.name} Hospitals in Mumbai`]: `/hospitals/${categoryObj?.slug}/mumbai`,
          [`${categoryObj?.name} Hospitals in Delhi`]: `/hospitals/${categoryObj?.slug}/delhi`,
          [`${categoryObj?.name} Hospitals in Bangalore`]: `/hospitals/${categoryObj?.slug}/bangalore`,
          [`${categoryObj?.name} Hospitals in Chennai`]: `/hospitals/${categoryObj?.slug}/chennai`,
          [`${categoryObj?.name} Hospitals in Hyderabad`]: `/hospitals/${categoryObj?.slug}/hyderabad`,
          [`${categoryObj?.name} Hospitals in Pune`]: `/hospitals/${categoryObj?.slug}/pune`,
          [`${categoryObj?.name} Hospitals in Ahmedabad`]: `/hospitals/${categoryObj?.slug}/ahmedabad`,
          [`${categoryObj?.name} Hospitals in Kolkata`]: `/hospitals/${categoryObj?.slug}/kolkata`,
          [`${categoryObj?.name} Hospitals in Noida`]: `/hospitals/${categoryObj?.slug}/noida`,
          [`${categoryObj?.name} Hospitals in Gurgaon`]: `/hospitals/${categoryObj?.slug}/gurgaon`,
        },
      };
    } catch (error: any) {
      throw error;
    }
  }

  async categoryBasedLinks(categoryId: number) {
    try {
      let result: LooseObject = {
        label: "Other Searched Category Hospitals",
        links: {},
      };
      const countryObj: {
        id: number;
        name: string;
        slug: string;
      } | null = await this.countryRepo.getCountryById(COUNTRY_ID.INDIA);

      if (countryObj) {
        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepo.getCountryCategoryIds(countryObj?.id);
        let categoryObj = await this.categoryRepo.getCategoryById(categoryId);

        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];
        if (categoryIds && categoryIds?.length > 0) {
          let categories = await this.categoryRepo.getCategoriesByCategoryIds(
            categoryIds
          );

          if (categoryObj?.name) {
            categories = categories.filter((item) => {
              return item !== categoryObj?.id;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${countryObj?.name}`
            ] = `/hospitals/${category.slug}/${countryObj?.slug}`;
          });
        }
      }
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedDoctorListing(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[]
  ) {
    try {
      let related_doctor_listing: any = {
        label: "Related Doctors",
        links: {},
      };
      let service_ids: number[] = [];
      let doctors: any = [];
      for (let i = 0; i < category_ids.length; i++) {
        service_ids = [
          ...service_ids,
          ...(await this.categoryRepo.getServiceIdsByCategoryId(
            category_ids[i]
          )),
        ];
      }

      //Remove Duplicate service ids
      service_ids = [...new Set(service_ids)];
      let specialization_ids: any = [];
      for (let i = 0; i < category_ids.length; i++) {
        const result = await this.categoryRepo.getSpecializationIdsByCategoryId(
          category_ids[i]
        );
        if (result) specialization_ids = [...specialization_ids, ...result];
      }

      //Remove Duplicate specialization ids
      specialization_ids = [...new Set(specialization_ids)];

      const serviceCountryPageObj = await getQueryManager()
        .createQueryBuilder(Service, "service")
        .select(["slug.slug AS slug", "service.name AS name"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = service.id AND slug.sluggable_type = 'Service'"
        )
        .where(
          "service.id IN (:...service_ids) AND service.has_country_page = 1 AND service.status_id = 1",
          { service_ids }
        )
        .getRawMany();

      const specializationCountryPageObj = await getQueryManager()
        .createQueryBuilder(Specialization, "specialization")
        .select(["slug.slug AS slug", "specialization.name AS name"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = specialization.id AND slug.sluggable_type = 'Specialization'"
        )
        .where(
          "specialization.id IN (:...specialization_ids) AND specialization.has_country_page = 1 AND specialization.status_id = 1",
          {
            specialization_ids,
          }
        )
        .getRawMany();

      for (let service of serviceCountryPageObj) {
        related_doctor_listing.links[
          `${service.name} Doctors in India`
        ] = `/${service.slug}/india`;
      }
      for (let specialization of specializationCountryPageObj) {
        related_doctor_listing.links[
          `${specialization.name} Doctors in India`
        ] = `/${specialization.slug}/india`;
      }

      for (let i = 0; i < tags.length; i++) {
        if (tags[i].type === "City") {
          const specializations = await getQueryManager()
            .createQueryBuilder(Slug, "slug")
            .select([
              "city.id AS id",
              "city.name AS name",
              "slug.slug AS city_slug",
              "specialization_slug.slug AS specialization_slug",
              "specialization.name AS specialization_name",
            ])
            .where(
              "(Count(DISTINCT(dv.doctor_id)) from doctor_visits dv inner join facilities f on dv.facility_id = f.id where f.city_id = city.id) > 4"
            )
            .leftJoin("slug.city", "city", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "specialization_slug",
              "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
              { specialization_ids }
            )
            .leftJoin(
              Specialization,
              "specialization",
              "specialization.id = specialization_slug.sluggable_id"
            )

            .where("city.name=:name and city.id=:id", {
              name: tags[i].tag,
              id: tags[i].id,
            })
            .andWhere(
              "specialization.status_id = 1 AND specialization.has_city_page = 1"
            )
            .limit(4)
            .getRawMany();

          doctors = [...doctors, ...specializations];
          if (doctors.length > 10) break;
        } else {
          if (tags[i].type === "Specialization") {
            let specializations = await getQueryManager()
              .createQueryBuilder(Slug, "slug")
              .select([
                "specialization_slug.slug AS specialization_slug",
                "specialization.name AS specialization_name",
              ])

              .leftJoin(
                Slug,
                "specialization_slug",
                "specialization_slug.sluggable_id IN (:...specialization_ids) and specialization_slug.sluggable_type = 'Specialization'",
                { specialization_ids }
              )
              .leftJoin(
                Specialization,
                "specialization",
                "specialization.id = specialization_slug.sluggable_id"
              )

              .andWhere("specialization.status_id = 1")
              .limit(4)
              .getRawMany();

            doctors = [...doctors, ...specializations];
            if (doctors.length > 10) break;
          }
        }
      }
      doctors = [...new Set(doctors)];
      const doctorsLength = doctors.length > 10 ? 10 : doctors.length;

      for (let i = 0; i < doctorsLength; i++) {
        const doctor = doctors[i];
        if (doctor.city_slug && doctor.service_name) {
          related_doctor_listing.label = `${doctor.service_name} Doctors in ${doctor.name}`;
          related_doctor_listing.links[
            `${doctor?.service_name}`
          ] = `/${doctor.service_slug}/${doctor.city_slug}`;
        } else if (doctor.city_slug && doctor.specialization_slug) {
          related_doctor_listing.label = `${doctor.specialization_slug} Doctors in ${doctor.name}`;
          related_doctor_listing.links[
            `${doctor.specialization_name}`
          ] = `/${doctor.specialization_slug}/${doctor.name}`;
        } else {
          related_doctor_listing.links[
            `${
              doctor.service_name || doctor.specialization_name
            } Doctors in India`
          ] = `/${doctor.service_slug || doctor.specialization_slug}/india`;
        }
      }

      related_doctor_listing.links = Object.fromEntries(
        Object.entries(related_doctor_listing.links).slice(0, 6)
      );
      return related_doctor_listing;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  getLastEditAttribute(updated_at: Date, created_at: Date) {
    try {
      updated_at = new Date(updated_at);
      const monthNames: string[] = [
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

      if (updated_at?.valueOf() > created_at?.valueOf())
        return `Updated on ${updated_at.getDate?.()}th, ${
          monthNames[updated_at?.getMonth?.()]
        }'${updated_at?.getFullYear?.() % 100}`;
      else
        return `Created on ${created_at?.getDate?.()}th, ${
          monthNames[created_at?.getMonth?.()]
        }'${created_at?.getFullYear?.() % 100}`;
    } catch (error) {
      throw error;
    }
  }
  async getRelatedQuestions(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    categoryObj: { name: string; slug: string; id: number }[]
  ) {
    try {
      let related_questions: {
        label: string;
        questions_count: number;
        hub_page_links: LooseObject;
        hub_page_link: string;
        questions: LooseObject[];
      } = {
        label: "",
        questions_count: 0,
        hub_page_links: {},
        hub_page_link: "",
        questions: [],
      };

      if (category_ids?.length > 0) {
        let length = categoryObj?.length > 4 ? 4 : categoryObj?.length;

        for (let i = 0; i < length; i++) {
          let category_name = categoryObj[i].name;
          related_questions.hub_page_links[
            `${category_name}`
          ] = `/questions/${categoryObj[i].slug}`;
        }

        related_questions.hub_page_link = `/questions/${
          categoryObj[length - 1].slug
        }`;

        let tag_ids: number[] = [];
        if (tags) {
          for (let i = 0; i < tags?.length; i++) {
            tag_ids.push(tags[i].id);
          }
        }
        const questions = await getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS question_body",
            "question_slug.slug AS question_slug",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "answer.updated_at AS updated_at",
            "answer.created_at AS created_at",
            "question.author_id",
            "question.author_type",
            "question.created_at",
            "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body,'author_type',answer.author_type,'first_name',doctor.first_name,'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name, 'display_pcture', media.name))as top_answer",
            "qcategory.category_id",
          ])
          .innerJoin(
            "question.answers",
            "answer",
            "answer.author_type = 'Doctor'"
          )
          .orderBy("answer.created_at", "DESC")
          .groupBy("answer.id")
          .groupBy("question.id")
          .innerJoin("answer.doctor", "doctor")
          .leftJoin(
            "doctor.slug",
            "slug",
            "slug.sluggable_id = doctor.id and slug.sluggable_type = 'Doctor'"
          )
          .leftJoin(
            Media,
            "media",
            "doctor.id = media.entity_id AND media.entity_type = 'Doctor'"
          )
          .leftJoin(
            "question.slug",
            "question_slug",
            "question_slug.sluggable_id = question.id and question_slug.sluggable_type = 'Question'"
          )
          .innerJoin(
            "question.questionCategory",
            "qcategory",
            "qcategory.category_id IN (:...category_ids)",
            { category_ids }
          )
          .innerJoin("qcategory.category", "category")
          .leftJoin(
            Tag,
            "tag",
            "tag.owner_type = 'City' and tag.id in (:...tag)",
            {
              tag: tag_ids,
            }
          )
          .orderBy("question.created_at", "DESC")
          .where("question.status_id = 1 and answer.status_id = 1")
          .execute();

        related_questions.questions_count = questions?.length;
        related_questions.label = `Question and Answers (${questions.length})`;
        const relatedQuestionsLength =
          related_questions.questions_count > 4
            ? 4
            : related_questions.questions_count;
        for (let i = 0; i < relatedQuestionsLength; i++) {
          related_questions.questions.push({
            body: questions[i]?.question_body,
            slug: questions[i]?.question_slug,
            meta_text: `${questions[i]?.patient_gender || ""}${
              questions[i]?.patient_gender && questions[i]?.patient_age
                ? " | "
                : ""
            }${questions[i]?.patient_age || ""}`,
            updated_at: await this.getLastAnsweredAttribute(
              questions[i].updated_at
            ),
            top_answer: {
              body: questions[i]?.top_answer[0].body,
              author: {
                author_type: questions[i]?.top_answer[0]?.author_type,
                full_name: `${questions[i]?.top_answer[0]?.title_name} ${questions[i]?.top_answer[0]?.first_name} ${questions[i]?.top_answer[0]?.last_name}`,
                display_picture: questions[i].top_answer[0].display_pcture
                  ? {
                      url: getImageUrl(
                        questions[i].top_answer[0].display_pcture,
                        "doctor_listing_desktop"
                      ),
                      alt_text: `${questions[i].top_answer[0].first_name}'s logo`,
                    }
                  : {
                      url: null,
                      alt_text: `${questions[i].top_answer[0].first_name}'s logo`,
                    },
                slug: questions[i]?.top_answer[0]?.slug,
                url: `/doctor/${questions[i]?.top_answer[0]?.slug}`,
              },
            },
          });
        }
      }
      return related_questions;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getRelatedFacilityListing(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    CATEGORY: { name: string; slug: string; id: number }[]
  ) {
    try {
      let related_facility_listing: {
        label: string;
        links: LooseObject;
      } = {
        label: "Relevant Hospitals",
        links: {},
      };
      let facilities: any = [];
      for (let i in tags) {
        if (tags[i].type === "City") {
          facilities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select([
              "city.name AS name",
              "slug.slug AS city_slug",
              "category_slug.slug AS category_slug",
              "category.name AS category_name",
            ])
            .where("city.name=:name and city.id=:id", {
              name: tags[i].tag,
              id: tags[i].id,
            })
            .leftJoin("city.slug", "slug", "slug.sluggable_type = 'City'")
            .leftJoin(
              Slug,
              "category_slug",
              "category_slug.sluggable_id IN (:...category_id) and category_slug.sluggable_type = 'Category'",
              { category_ids }
            )
            .leftJoin("slug.category", "category")
            .limit(8)
            .getRawMany();
        }
      }
      if (facilities.length > 2) {
        for (let i = 0; i < facilities.length; i++) {
          related_facility_listing.links[
            `${facilities[i].category_name} Hospitals in ${facilities[i].name}`
          ] = `/hospitals/${facilities[i].category_slug}/${facilities[i].city_slug}`;
        }
      } else {
        for (let i = 0; i < CATEGORY.length; i++) {
          related_facility_listing.links[
            `${CATEGORY[i].name} Hospitals in India`
          ] = `/hospitals/${CATEGORY[i].slug}/india`;
        }
      }
      return related_facility_listing;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  getLastAnsweredAttribute(updated_at: Date) {
    try {
      const monthNames: string[] = [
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

      if (updated_at?.getDate() === 1)
        return `${updated_at?.getDate()}st ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else if (updated_at?.getDate() === 2)
        return `${updated_at?.getDate()}nd ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else if (updated_at?.getDate() === 3)
        return `${updated_at?.getDate()}rd ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
      else
        return `${updated_at?.getDate()}th ${
          monthNames[updated_at?.getMonth()]
        }'${updated_at?.getFullYear() % 100}`;
    } catch (error) {
      throw error;
    }
  }

  async getLeadFormSource(category_ids: number[], title: string) {
    try {
      let lead_form_source: {
        source: string;
        service: null;
        specialization: {
          id: number | null;
          name: string;
        };
      } = {
        source: "",
        service: null,
        specialization: {
          id: null,
          name: "",
        },
      };

      lead_form_source.source = title;
      const specializationsIds =
        await this.categoryRepo.getSpecializationIdsByCategoryId(
          category_ids[0]
        );

      if (specializationsIds && specializationsIds?.length > 0) {
        lead_form_source.specialization.id = specializationsIds[0];
        const spec_name = await getQueryManager()
          .createQueryBuilder(Specialization, "specialization")
          .select(["specialization.name AS name"])
          .where("specialization.id=:id", {
            id: specializationsIds[0],
          })
          .getRawOne();

        lead_form_source.specialization.name = `${spec_name.name}`;
      }

      return lead_form_source;
    } catch (err: any) {
      handleDbException(err);
    }
  }
}

export default PatientStoryService;
