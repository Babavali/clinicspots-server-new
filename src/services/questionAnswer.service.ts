import _, { result } from "lodash";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { PageOptionsDto } from "../dtos";
import { getImageUrl } from "./image.service";
import { Page } from "../entity";
import { getCanonicalUrl } from "../utils/canonical.util";
import axios from "axios";
import config from "../config";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { GetCategoryEntity } from "../types/GetEntity.type";
import LooseObject from "../types/LooseObject";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { sendRedisResponse } from "../utils/index.util";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { getTranslatedText } from "../utils/translationRequest.util";
export default class QuestionAnswerService {
  protected questionAnswerRepo = container.cradle.quesAnsRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected specRepo = container.cradle.specializationRepo;
  protected blogRepo = container.cradle.blogRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected docService = container.cradle.doctorService;
  protected countryRepo = container.cradle.countryRepository;
  protected doctorRepo = container.cradle.doctorRepo;
  protected employeeRepo = container.cradle.employeeRepo;
  protected docRepo = container.cradle.doctorRepo;
  protected costRepo = container.cradle.costRepository;
  protected facilityRepo = container.cradle.facilityRepo;
  protected cityRepo = container.cradle.cityRepository;

  async submitQuestionWithoutUser(body) {
    try {
      return this.questionAnswerRepo.submitQuestionWithoutUser(body);
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async questionPage(
    xPublicUrl: string,
    questionSlug: string,
    pageOptionsDto: PageOptionsDto,
    lang_code?: string
  ) {
    try {
      const slugObj = await this.slugRepo.getEntityBySlug(questionSlug);
      let QuestionObj: any = await this.questionAnswerRepo.questionPage(
        slugObj,
        lang_code
      );

      if (lang_code) {
        QuestionObj[0].body = QuestionObj[0].translation.body;
        QuestionObj[0].title = QuestionObj[0].translation.title;
      }
      QuestionObj[0] = _.omit(QuestionObj[0], ["translation"]);
      let result = QuestionObj[0];

      result.category = _.uniqBy(
        result?.category,
        function (obj: { id: number; name: string; slug: string }) {
          return obj.id;
        }
      ).map((cat) => {
        return {
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
        };
      });

      result.tag = _.uniqBy(
        result?.tag,
        function (obj: { id: number; tag: string; tag_id: number }) {
          return obj.id;
        }
      ).map((tag) => {
        return {
          id: tag.id,
          tag: tag.tag,
          tag_id: tag.tag_id,
        };
      });

      const data = await Promise.all(
        QuestionObj.map(async (obj) => {
          return {
            id: obj.id,
            title: obj.title,
            body: obj.body,
            slug: obj.slug,
            anonymity: obj.anonymity === 1 ? true : false,
            source_url: obj.source_url,
            status:
              obj.status_id === 1
                ? "Published"
                : obj.status_id === 2
                ? "Trashed"
                : "Under Review",
            meta_text:
              obj?.patient_age && obj.patient_gender
                ? `${obj?.patient_gender} | ${obj?.patient_age}`
                : null,
            answers_count: obj.answers_count,
            categories: obj.category
              ? await this.getCategoryObj(obj.category)
              : null,
          };
        })
      );

      const answersArr = await this.getAnswersOfQuestion(
        result.id,
        pageOptionsDto,
        //@ts-ignore
        lang_code
      );

      const internalLinkings = await Promise.all([
        this.getRelatedFacilityBasedLinks(result.category[0]),
        this.getRelatedSpecializationLinks(),
      ]);

      return {
        question: data[0],
        answers_count: result.answers_count,
        answers: { data: answersArr.data, meta: answersArr.meta },
        title: result?.title
          ? `${result.title.substring(0, 65)} | ClinicSpots`
          : `${result.body.substring(0, 65)} | ClinicSpots`,
        description: answersArr[0]?.body?.replace(/\n/g, " ").substring(0, 155),
        canonical_url: getCanonicalUrl(xPublicUrl),
        breadcrumbs: {
          Home: "/",
          Questions: "/questions",
          [`${result.body.substring(0, 65)}`]: `/question/${result.slug}`,
        },
        related_blogs: await this.getRelatedBlogs(result.category[0]),
        related_cost_pages: await this.relatedCostPages(result.category[0]),
        internal_linkings: internalLinkings,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedSpecializationLinks() {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      const redisKey = `${REDIS_KEYS.QA_DOCTOR_LINKS}`;
      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.QA, this.getRelatedSpecializationLinks.name);

        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(ENTITY.QA, this.getRelatedSpecializationLinks.name);
      }

      const specializations =
        await this.countryRepo.getTopSpecializationsHavingDoctorsByCountryId(
          COUNTRY_ID.INDIA
        );

      for (let index = 0; index < specializations.length; index++) {
        const spec = specializations[index];

        if (spec) result.links[`${spec.name} in India`] = `/${spec.slug}/india`;

        if (Object.keys(result.links).length >= 10) break;
      }

      result.label = `Top ${
        Object.keys(result.links).length
      } Specialization Doctors in India`;

      await redisClient.set(redisKey, JSON.stringify(result), {
        EX: EXPIRY.SEVEN_DAYS,
      });

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedFacilityBasedLinks(category: GetCategoryEntity) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (category?.id) {
        const redisKey = `${REDIS_KEYS.QA_FACILITY_LINKS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.getRelatedFacilityBasedLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.getRelatedFacilityBasedLinks.name);
        }

        const categories =
          await this.countryRepo.getParentCategoriesHavingFacilitiesByCountryId(
            COUNTRY_ID.INDIA,
            FACILITY_TYPE.HOSPITAL
          );

        for (let index = 0; index < categories.length; index++) {
          const category = categories[index];

          if (category?.id)
            result.links[
              `${category.name} Hospitals in India`
            ] = `/hospitals/${category.slug}/india`;

          if (Object.keys(result.links).length >= 10) break;
        }

        result.label = `Top ${
          Object.keys(result.links).length
        } Category Hospitals in Country`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async relatedQuestionsByCategoryId(category: GetCategoryEntity) {
    try {
      let result: {
        label: string;
        questions_count: number;
        hub_page_link: string;
        hub_page_links: {};
        questions: {}[];
      } = {
        label: `Questions & Answers ${
          category?.name ? 'on "' + category.name + '"' : ""
        }`,
        questions_count: 0,
        hub_page_link: `/questions/${category?.slug || ""}`,
        hub_page_links: {},
        questions: [],
      };

      let questions = await this.categoryRepo.getCategoryRelatedQuestions(
        category?.id
      );

      if (questions?.length > 0) {
        questions = questions.slice(0, 5);

        const questionsArray: {}[] = [];
        questions.forEach((question) => {
          questionsArray.push({
            body: question.body,
            slug: question.slug,
            meta_text:
              question?.patient_age && question.patient_gender
                ? `${question?.patient_gender} | ${question?.patient_age}`
                : null,
            updated_at: this.getLastEditAttribute(
              new Date(question.updated_at)
            ),
            top_answer: {
              body: question.answer_body,
              author: {
                author_type: question.answer_author_type,
                full_name: `${question?.title_name} ${question?.first_name} ${question?.last_name}`,
                display_picture: question?.media_name
                  ? {
                      url: getImageUrl(
                        question?.media_name,
                        "doctor_profile_desktop"
                      ),
                      alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: "Doctor's profile picture",
                    },
                slug: question.docSlug,
                url: `/doctor/${question.docSlug}`,
              },
            },
          });
        });

        const childCategories = await this.categoryRepo.getChildCategories(
          category?.id
        );

        const parentCategory = await this.categoryRepo.getParentCategory(
          category?.id
        );

        const hub_page_links: {
          [key: string]: string;
        } = {};

        if (childCategories.length > 0) {
          childCategories.forEach((child) => {
            hub_page_links[child.name] = `/questions/${child.slug}`;
          });
        }

        if (parentCategory?.name) {
          hub_page_links[
            parentCategory.name
          ] = `/questions/${parentCategory.slug}`;
        }

        if (category?.name)
          hub_page_links[category.name] = `/questions/${category.slug}`;

        result.label = `Questions & Answers ${
          category?.id ? 'on "' + category.name + '"' : ""
        } (${questionsArray.length})`;
        result.questions_count = questionsArray.length;
        result.hub_page_link = `/questions/${category?.slug || ""}`;
        result.hub_page_links = hub_page_links;
        result.questions = questionsArray;
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  getLastEditAttribute(updated_at: Date) {
    try {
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

      if (updated_at.getDate() === 1)
        return `${updated_at.getDate()}st ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else if (updated_at.getDate() === 2)
        return `${updated_at.getDate()}nd ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else if (updated_at.getDate() === 3)
        return `${updated_at.getDate()}rd ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
      else
        return `${updated_at.getDate()}th ${
          monthNames[updated_at.getMonth()]
        }'${updated_at.getFullYear() % 100}`;
    } catch (error) {
      throw error;
    }
  }

  async specializationBasedLinks() {
    try {
      let result: LooseObject = {
        label: "Other Searched Doctor Specializations",
        links: {},
      };
      const countryObj: {
        id: number;
        name: string;
        slug: string;
      } | null = await this.countryRepo.getCountryById(COUNTRY_ID.INDIA);

      if (countryObj) {
        const costPages = await this.costRepo.getCountryCategoryIds(
          countryObj?.id
        );
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];

        let specIds: number[] = [];
        for (let index = 0; index < categoryIds.length; index++) {
          const element = categoryIds[index];
          const result =
            await this.categoryRepo.getSpecializationIdsByCategoryId(element);
          if (result) {
            specIds.push(...result);
          }
        }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const specializations: {
          name: string;
          slug: string;
        }[] = await this.specRepo.getSpecializationLinksByLocationByCountry(
          countryObj?.id,
          specIds
        );

        specializations.forEach((specialization) => {
          result.links[
            `${specialization?.name}s in ${countryObj?.name}`
          ] = `/${specialization.slug}/${countryObj?.slug}`;
        });
      }
      return result;
    } catch (error: any) {
      Logger.log(error?.message);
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
        const costPages: Page[] = await this.costRepo.getCountryCategoryIds(
          countryObj?.id
        );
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
      Logger.log(error?.message);
      throw error;
    }
  }

  async getRelatedServicesCost(categoryId: number) {
    try {
      let result: LooseObject = {
        label: "Other Searched Services",
        links: {},
      };

      let categoryObj = await this.categoryRepo.getCategoryById(categoryId);
      const countryObj: {
        id: number;
        name: string;
        slug: string;
      } | null = await this.countryRepo.getCountryById(COUNTRY_ID.INDIA);

      const serviceIds: number[] =
        await this.categoryRepo.getServiceIdsByCategoryId(categoryObj?.id);
      const services = await this.cityRepo.getServicesHavingDoctorsByCityId(
        COUNTRY_ID.INDIA,
        serviceIds
      );
      services.forEach((service) => {
        if (service)
          result.links[
            `${service?.name} in ${countryObj?.name}`
          ] = `/${service.slug}/${countryObj?.slug}`;
      });
      return result;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async getTopFacilities() {
    try {
      let arr = {
        label: `Nearby Hospitals`,
        links: {},
      };
      let nearbyFacilities = await this.facilityRepo.getTopFacilities();

      nearbyFacilities = nearbyFacilities.map((obj) => {
        return (arr.links[obj?.name] = `/hospital/${obj.slug}`);
      });
      return arr;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async relatedQuestions(
    body: string,
    category: {
      id: number;
      name: string;
      slug: string;
    }[]
  ) {
    try {
      const categoriesCsvStr: string = category
        .map((category) => category.name)
        .join(",");
      await axios({
        method: "post",
        url: `${config.enterprise_search.url}/api/as/v1/engines/search-questions/search`,
        data: {
          query: body.substring(0, 125),
          precision: 1,
          page: { size: 13 },
          filters: { categories: [categoriesCsvStr] },
        },
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.enterprise_search.api_key}`,
        },
      })
        .then((res) => {
          Logger.info(res);
          return res;
        })
        .catch(() => {});
      return [];
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async getRelatedBlogs(category: GetCategoryEntity) {
    try {
      return this.categoryRepo.getBlogsByCategoryId(category?.id);
    } catch (error: any) {
      throw error;
    }
  }

  async relatedCostPages(category: GetCategoryEntity) {
    try {
      let result: {
        label: string;
        links: LooseObject;
      } = {
        label: "",
        links: {},
      };

      if (category?.id) {
        const redisKey = `${REDIS_KEYS.QA_RELATED_COST_LINKS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.QA, this.relatedCostPages.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.QA, this.relatedCostPages.name);

          const serviceIds = await this.categoryRepo.getServiceIdsByCategoryIds(
            [category?.id]
          );

          const costPages =
            await this.serviceRepo.getCountryCostPagesByServiceIds(serviceIds);

          if (costPages.length > 0) {
            for (let i = 0; i < costPages.length; i++) {
              const costPage = costPages[i];

              if (costPage)
                result.links[
                  `${costPage.name} Cost in India`
                ] = `${costPage.slug}`;
            }
          }

          result.label = `Top 10 Top ${
            Object.keys(result.links).length
          } Related Category Cost in Country`;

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

  async getAnswersOfQuestion(
    questionId: number,
    pageOptionsDto: PageOptionsDto,
    lang_code?: string
  ) {
    try {
      let key: string;
      if (lang_code) {
        key = `${REDIS_KEYS.ANSWERS_LIST}:${ASSISTED_KEYS.QUESTION_ID}#${questionId}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}:${ASSISTED_KEYS.LANG_CODE}:${lang_code}`;
      } else {
        key = `${REDIS_KEYS.ANSWERS_LIST}:${ASSISTED_KEYS.QUESTION_ID}#${questionId}:${ASSISTED_KEYS.PAGE_NUMBER}#${pageOptionsDto.page}`;
      }
      const cacheResults = await redisClient.get(key);
      if (cacheResults) {
        logCacheHit(ENTITY.QA, this.getAnswersOfQuestion.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.QA, this.getAnswersOfQuestion.name);
        let answers = await this.questionAnswerRepo.getAnswersOfQuestion(
          questionId,
          pageOptionsDto,
          lang_code
        );
        let result;
        if (answers) {
          let data = await Promise.all(
            answers.data.map(async (obj) => {
              if (lang_code) {
                obj.body = obj.translation.body;
                obj = _.omit(obj, ["translation"]);
              }
              let author: any = {};
              if (obj.author_type === "Employee") {
                author = await this.employeeRepo.getEmployeeById(obj.author_id);
              } else {
                author = await this.docRepo.getDoctorById(obj.author_id);
              }
              const doctorSpecializations =
                obj.author_type === "Doctor"
                  ? await this.doctorRepo.getDoctorSpecializations(author.id)
                  : null;
              const specializations = doctorSpecializations?.map(
                (specialization) => {
                  return specialization?.name;
                }
              );
              let doctorFullName =
                obj.author_type === "Doctor"
                  ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                  : `${author?.first_name} ${author?.last_name}`;
              let experienceText = this.getDoctorExperience(author?.start_year);
              let lastUpdateText = `Answered on ${this.getLastAnsweredAttribute(
                obj.updated_at
              )}`;
              if (lang_code) {
                doctorFullName = await getTranslatedText(
                  doctorFullName,
                  lang_code
                );
                experienceText = await getTranslatedText(
                  experienceText,
                  lang_code
                );
                lastUpdateText = await getTranslatedText(
                  lastUpdateText,
                  lang_code
                );
              }
              return {
                id: obj.id,
                body: obj.body,
                last_update_text: lastUpdateText,
                author: {
                  author_type: obj.author_type,
                  full_name: doctorFullName,
                  bio: null,
                  slug: (author?.status_id && author?.slug) || null,
                  url:
                    author?.status_id && author?.slug
                      ? `/doctor/${author?.slug}`
                      : null,
                  phone: author?.phone || null,
                  experience: experienceText || null,
                  display_picture: author?.media
                    ? {
                        url: getImageUrl(
                          author?.media,
                          "doctor_profile_desktop"
                        ),
                        alt_text: `${author?.title_name} ${author?.first_name} ${author?.last_name}'s profile picture`,
                      }
                    : {
                        url: null,
                        alt_text: `${author?.first_name} ${author?.last_name}'s profile picture`,
                      },
                  specializations: specializations,
                },
              };
            })
          );
          result = {
            data: data,
            meta: answers.meta,
          };
        }
        await redisClient.set(key, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
        return result;
      }
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  getDoctorExperience(start_year: number) {
    const experienceYear = new Date().getFullYear() - start_year;
    return experienceYear > 1
      ? `${experienceYear} years of experience`
      : `${experienceYear} year of experience`;
  }

  async getCategoryObj(category) {
    try {
      let result: any = [];
      category?.forEach(async (obj) => {
        const categoryObj = await this.categoryRepo.getCategoryById(obj.id);
        if (categoryObj?.id) {
          result.push({
            id: categoryObj.id,
            name: categoryObj.name,
            slug: {
              slug: categoryObj.slug,
              entity_type: "Category",
            },
            parent_id: categoryObj.parent_id,
            facility_listing_type: categoryObj.facility_listing_type,
            services: [],
            specializations: [],
          });
        }
      });
      // result = result
      // result = _.uniq(result, "id");
      result = _.uniqWith(result, _.isEqual);

      return result;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async questionListing(
    pageType: string,
    page: Page,
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      let questionAnswers: any = await this.questionAnswerRepo.questionListing(
        pageOptionsDto
      );

      const questionsData: any = await Promise.all(
        questionAnswers.data.map(async (question) => {
          const answeredOnText = this.getLastAnsweredAttribute(
            question?.updated_at
          );

          let author: any = {};
          if (question.author_type === "Employee") {
            author = await this.employeeRepo.getEmployeeById(
              question.author_id
            );
          } else {
            author =
              (await this.docRepo.getDoctorById(question.author_id)) || null;
          }
          const doctorSpecializations =
            question.author_type === "Doctor"
              ? await this.doctorRepo.getDoctorSpecializations(author?.id)
              : null;
          const specializations = doctorSpecializations?.map(
            (specialization) => {
              return specialization?.name;
            }
          );
          question.category = _.uniqBy(
            question?.category,
            function (obj: { name: string; slug: string }) {
              return obj.name;
            }
          ).map((ques) => {
            return {
              name: ques.name,
              slug: ques.slug,
            };
          });
          return {
            id: question.id,
            title: question.title,
            body: question.body,
            slug: question.slug,
            anonymity: question.anonymity === 1 ? true : false,
            meta_text:
              question.patient_age && question.patient_gender
                ? `${`${question.patient_gender} | ${question.patient_age}`}`
                : null,
            answers_count: question.answers_count,
            categories: question?.category,
            top_answer: {
              body: question.answer_body,
              last_update_text: answeredOnText
                ? `Answered on ${answeredOnText}`
                : null,
              author: {
                author_type: question.author_type,
                full_name:
                  question.author_type === "Doctor"
                    ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                    : `${author?.first_name} ${author?.last_name}`,
                bio: null,
                slug: (author?.status_id && author?.slug) || null,
                url:
                  author?.status_id && author?.slug
                    ? `/doctor/${author?.slug}`
                    : null,
                phone: author?.phone || null,
                experience:
                  this.getDoctorExperience(author?.start_year) || null,
                display_picture: author?.media
                  ? {
                      url: getImageUrl(author?.media, "doctor_profile_desktop"),
                      alt_text: `${author?.title_name} ${author?.first_name} ${author?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: `${author?.first_name} ${author?.last_name}'s profile picture`,
                    },
                specializations: specializations,
              },
            },
          };
        })
      );

      const result = {
        questions: questionsData,
        meta: questionAnswers.meta,
        category_ids: [],
        pinned_questions: page?.meta_data?.pinned_questions || null,
        listing_type: pageType,
        title: "Ask a Doctor Online FREE Questions on WhatsApp | ClinicSpots",
        description:
          "Talk to the best doctors online in India. Get free opinions for any medical issues. Ask free medical questions on WhatsApp and receive helpful health advice from the top doctors in India.",
        robots: this.robots(page, questionAnswers),
        canonical_url: getCanonicalUrl(xPublicUrl),
        page_heading:
          page?.meta_data?.page_heading || "Healthcare & Treatments",
        bottom_content: page?.meta_data?.bottom_content || null,
        total_questions_text: `${questionAnswers.meta.total} questions answered by doctors & treatment decisions assisted by team clinicspots.`,
        hospital_link: {
          label: "BEST HOSPITALS IN INDIA",
          url: "/hospitals",
        },
        breadcrumbs: {
          Home: "/",
          Questions: "/questions",
        },
        // relevant_links: await this.questionAnswerRepo.getRelevantLinks(),
      };
      return result;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async questionCategoryListing(
    pageType: string,
    page: Page,
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto,
    categorySlug: string
  ) {
    try {
      const categorySlugObj = await this.slugRepo.getEntityBySlug(categorySlug);
      const categoryObj: GetCategoryEntity =
        await this.categoryRepo.getCategoryBySlug(categorySlug);

      let questionAnswers: any = await this.questionAnswerRepo.questionListing(
        pageOptionsDto,
        categorySlugObj
      );

      const questionsData: any = await Promise.all(
        questionAnswers.data.map(async (question) => {
          const answeredOnText = this.getLastAnsweredAttribute(
            question?.updated_at
          );

          let author: any = {};
          if (question.author_type === "Employee") {
            author = await this.employeeRepo.getEmployeeById(
              question.author_id
            );
          } else {
            author = await this.docRepo.getDoctorById(question.author_id);
          }
          const doctorSpecializations =
            question.author_type === "Doctor"
              ? await this.doctorRepo.getDoctorSpecializations(author.id)
              : null;
          const specializations = doctorSpecializations?.map(
            (specialization) => {
              return specialization?.name;
            }
          );
          return {
            id: question.id,
            title: question.title,
            body: question.body,
            slug: question.slug,
            anonymity: question.anonymity === 1 ? true : false,
            meta_text:
              question.patient_age && question.patient_gender
                ? `${`${question.patient_gender} | ${question.patient_age}`}`
                : null,
            answers_count: question.answers_count,
            categories: question?.category,
            top_answer: {
              body: question.answer_body,
              last_update_text: answeredOnText
                ? `Answered on ${answeredOnText}`
                : null,
              author: {
                author_type: question.author_type,
                full_name:
                  question.author_type === "Doctor"
                    ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                    : `${author?.first_name} ${author?.last_name}`,
                bio: null,
                slug: (author?.status_id && author?.slug) || null,
                url:
                  author?.status_id && author?.slug
                    ? `/doctor/${author?.slug}`
                    : null,
                phone: author?.phone || null,
                experience:
                  this.getDoctorExperience(author?.start_year) || null,
                display_picture: author?.media
                  ? {
                      url: getImageUrl(author?.media, "doctor_profile_desktop"),
                      alt_text: `${author?.title_name} ${author?.first_name} ${author?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: `${author?.first_name} ${author?.last_name}'s profile picture`,
                    },
                specializations: specializations,
              },
            },
          };
        })
      );

      const categorySpecialization =
        await this.categoryRepo.getSpecializationsByCategoryId(categoryObj?.id);

      const result = {
        questions: questionsData,
        meta: questionAnswers.meta,
        category_ids: [categorySlugObj?.sluggable_id],
        pinned_questions: page?.meta_data?.pinned_questions || null,
        listing_type: pageType,
        title: page?.title
          ? page.title
          : `${categoryObj?.name} - Questions & Discussions | ClinicSpots`,
        description: page?.description ? page.description : null,
        robots: this.robots(page, questionAnswers),
        canonical_url: getCanonicalUrl(xPublicUrl),
        page_heading: page?.meta_data?.page_heading || categoryObj?.name,
        bottom_content: page?.meta_data?.bottom_content || null,
        total_questions_text: `${questionAnswers.meta.total} questions answered by doctors & treatment decisions assisted by team clinicspots.`,
        hospital_link: {
          label: _.toUpper(`BEST ${categoryObj?.name} hospitals IN INDIA`),
          url: `/hospitals/${categorySlugObj?.slug}`,
        },
        breadcrumbs: await this.getBreadcrumbs(categoryObj),
        relevant_links: await this.questionAnswerRepo.getRelevantLinks(
          categorySlugObj?.sluggable_id
        ),
        lead_form_source: {
          source: categorySlugObj?.slug,
          service: null,
          specialization: categorySpecialization || null,
        },
        top_facilities: await this.getTopFacilities(),
      };

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getLocationBasedHospitalLinks(categoryIds: number | undefined) {
    try {
      const categoryObj = await this.categoryRepo.getCategoryById(
        categoryIds?.[0]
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

  async getBreadcrumbs(category: GetCategoryEntity) {
    try {
      if (category?.parent_id) {
        // const categoryParent = await this.categoryRepo.getCategoryById(
        //   category?.parent_id
        // );
        return {
          Home: "/",
          Questions: "/questions",
          // [categoryParent?.name]: `/questions/${categoryParent?.slug}`,
        };
      }

      let result = {
        Home: "/",
        Questions: "/questions",
      };

      if (category?.name) {
        result[category?.name] = `/questions/${category?.slug}`;
      }

      return result;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  robots(customPage: Page, doctors) {
    if (process.env.NODE_ENV !== "production") {
      return "nofollow, noindex";
    }
    if (customPage?.meta_data?.robots) {
      return customPage.meta_data.robots;
    }

    if (doctors?.data?.length >= 4) {
      return "follow, index";
    }
    return "nofollow, noindex";
  }

  getLastAnsweredAttribute(updated_at: Date) {
    try {
      updated_at = new Date(updated_at);
      const monthNames: string[] = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July ",
        "August",
        "September",
        "October",
        "November",
        "December",
      ];

      if (updated_at?.getDate() === 1)
        return `${updated_at?.getDate()}st ${
          monthNames[updated_at?.getMonth()]
        } ${updated_at?.getFullYear()}`;
      else if (updated_at?.getDate() === 2)
        return `${updated_at?.getDate()}nd ${
          monthNames[updated_at?.getMonth()]
        } ${updated_at?.getFullYear()}`;
      else if (updated_at?.getDate() === 3)
        return `${updated_at?.getDate()}rd ${
          monthNames[updated_at?.getMonth()]
        } ${updated_at?.getFullYear()}`;
      else
        return `${updated_at?.getDate()}th ${
          monthNames[updated_at?.getMonth()]
        } ${updated_at?.getFullYear()}`;
    } catch (error) {
      throw error;
    }
  }
}
