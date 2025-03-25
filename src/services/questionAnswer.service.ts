import _ from "lodash";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { PageOptionsDto } from "../dtos";
import { getImageUrl } from "./image.service";
import { Page, Question } from "../entity";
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
import { formatDate, sendRedisResponse } from "../utils/index.util";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { NotFound } from "../exceptions";
import { User } from "../entity/user.entity";
import { VIEWS_TYPE } from "../utils/enums/viewsType.enum";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { QuestionTranslation } from "../entity/questionPageTranslation.entity";
import s from "connect-redis";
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
  protected utilityService = container.cradle.utilityService;
  protected utilityRepo = container.cradle.utilityRepository;

  async submitQuestion(
    body: Question & User & { question_id: number; phone_country: string }
  ) {
    try {
      const country = await this.countryRepo.getCountryByPhoneCode(
        body?.phone_country
      );
      //@ts-ignore
      body.phone = `+${country?.phonecode}${body?.phone}`;
      const submittedQuestion = await this.questionAnswerRepo.submitQuestion(
        body
      );

      if (body?.phone) {
        try {
          await this.utilityService.sendWhatsappTemplateMessage({
            phone: body?.phone?.toString(),
          });
        } catch (err: any) {
          Logger.warn(err);
        }
      }

      if (body?.email) {
        try {
          await this.utilityService.sendEmail({ email: body?.email });
        } catch (err: any) {
          Logger.warn(err);
        }
      }

      return submittedQuestion;
    } catch (err: any) {
      Logger.error(err);
      throw err;
    }
  }

  async questionPage(
    xPublicUrl: string,
    questionSlug: string,
    pageOptionsDto: PageOptionsDto,
    langCode = "en",
    is_new: any,
    doctorId: any
  ) {
    try {
      let result;
      const sluggable = await this.slugRepo.getEntityBySlug(questionSlug);
      if (
        ["ar", "de", "ru", "tr", "bn", "hi", "fr", "es", "te", "ta"].includes(
          langCode
        )
      ) {
        const translation = await this.questionAnswerRepo.getTranslatedQNAById(
          sluggable?.sluggable_id,
          langCode
        );
        result = translation?.translation;
        if (result) {
          result.is_translated = true;
          result.canonical_url = getCanonicalUrl(xPublicUrl, langCode);
        }
      }
      if (!result) {
        let question = await this.questionAnswerRepo.questionPage(sluggable);

        if (!question) {
          throw new NotFound({ message: "Question not found" });
        }

        await this.utilityService.updateViewCountInRedisCache(
          question.id,
          ENTITY.QA,
          VIEWS_TYPE.VIEW,
          xPublicUrl
        );

        question.category = _.uniqBy(
          question?.category,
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

        question.tag = _.uniqBy(
          question?.tag,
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

        const isQuestionBookmarked =
          await this.questionAnswerRepo.isQuestionBookmarked(
            question.id,
            doctorId
          );

        const questionData = {
          id: question.id,
          title: question.title,
          date: question.updated_at,
          published_on: question.published_on,
          body: question.body,
          slug: question.slug.slug,
          anonymity: question.anonymity === 1 ? true : false,
          source_url: question.source_url,
          status:
            question.status_id === 1
              ? "Published"
              : question.status_id === 2
              ? "Trashed"
              : "Under Review",
          meta_text:
            question?.patient_age && question.patient_gender
              ? `${question?.patient_gender} | ${question?.patient_age}`
              : null,
          answers_count: question.answers_count,
          categories: question.category
            ? await this.getCategoryObj(question.category)
            : null,
          is_bookmarked: isQuestionBookmarked,
        };

        const answersArr = await this.getAnswersOfQuestion(
          question.id,
          pageOptionsDto,
          is_new,
          doctorId
        );
        answersArr.data = await Promise.all(
          answersArr.data.map(async (answer) => {
            if ((answer.author.author_type = "Doctor")) {
              const facility = (
                await this.utilityRepo.getDoctorFacilities(
                  answer.author.author_id
                )
              )[0];
              if (facility) {
                facility.full_address = this.utilityService.getFullAddressLine(
                  facility.address_line,
                  facility.additional_address_line,
                  facility.landmark
                );
              }
              answer.facility = facility;
            }
            return answer;
          })
        );
        questionData.answers_count = answersArr.data.length;

        const internalLinkings = await Promise.all([
          this.getRelatedFacilityBasedLinks(question.category[0]),
          this.getRelatedSpecializationLinks(),
          this.getTopHospitalsInOtherCities(question.category.map((cat: { id: number }) => cat.id)),
        ]);

        result = {
          question: questionData,
          answers_count: answersArr.data.length,
          answers: { data: answersArr.data, meta: answersArr.meta },
          title: question?.title
            ? `${question.title.substring(0, 65)} | ClinicSpots`
            : `${question.body.substring(0, 65)} | ClinicSpots`,
          description: question.body
            ?.replace(/<\/?[^>]+(>|$)/g, "") // Removes HTML tags
            .replace(/\n/g, " ") // Replaces newlines with spaces
            .replace(/\s+/g, " ") // Replaces multiple spaces with a single space
            .trim() // Removes leading and trailing spaces
            .substring(0, 155), // Trims to 155 characters (if shorter, it stays as-is)
          canonical_url: getCanonicalUrl(xPublicUrl),
          breadcrumbs: {
            Home: "/",
            Questions: "/questions",
            [`${question.body.substring(0, 65)}`]: `/question/${question.slug}`,
          },
          related_blogs: await this.getRelatedBlogs(question.category[0]),
          related_cost_pages: await this.relatedCostPages(question.category[0]),
          related_questions: await this.relatedQuestionsByCategoryId(
            question.category[0],
            question?.id
          ),
          faqs: await this.getRelatedFaq(question.category[0]),
          internal_linkings: internalLinkings,
          lead_form_source: {
            category_id: question.category[0].id || null,
            specialization_id: null,
            service_id: null,
          },
          is_translated: await this.getIsQnATranslated(question.id),
        };
      }
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedFaq(
    category: GetCategoryEntity
  ): Promise<{ label: string; data: LooseObject[] }> {
    try {
      let result: { label: string; data: LooseObject[] } = {
        label: "Frequently Asked Questions",
        data: [],
      };

      let faqs;

      if (category?.id) {
        const cacheResults = await redisClient.get(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`
        );

        if (cacheResults) {
          logCacheHit(ENTITY.FACILITY, this.getRelatedFaq.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.FACILITY, this.getRelatedFaq.name);

          faqs = await this.categoryRepo.getFaqsByCategoryId(category.id);

          if (faqs?.length > 0) result.data = faqs;

          await redisClient.set(
            `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`,
            JSON.stringify(result),
            {
              EX: EXPIRY.SEVEN_DAYS,
            }
          );
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getIsQnATranslated(questionId: number | undefined) {
    try {
      if (questionId) {
        const qna = await freegetQueryManager()
          .createQueryBuilder(QuestionTranslation, "questionTranslation")
          .select("questionTranslation.id AS id")
          .where(
            "questionTranslation.translatable_id = :questionId AND questionTranslation.translatable_type = 'QA'",
            { questionId }
          )
          .getRawOne();

        if (qna) {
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

      result.label = `Top Doctors In Country By Specialty`;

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

        result.label = `Top Different Category Hospitals In Country`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async relatedQuestionsByCategoryId(
    category: GetCategoryEntity,
    questionId?: number
  ) {
    try {
      let result: {
        category: string;
        label: string;
        questions_count: number;
        hub_page_link: string;
        hub_page_links: {};
        questions: {}[];
      } = {
        category: category?.name || "",
        label: `Questions & Answers ${
          category?.name ? 'on "' + category.name + '"' : ""
        }`,
        questions_count: 0,
        hub_page_link: `/questions/${category?.slug || ""}`,
        hub_page_links: {},
        questions: [],
      };

      let questions = questionId
        ? await this.questionAnswerRepo.getCategoryRelatedQuestions(
            category?.id,
            questionId
          )
        : await this.categoryRepo.getCategoryRelatedQuestions(category?.id);
      const count = questions.length;
      if (questions?.length > 0) {
        questions = questions.slice(0, 20);

        const questionsArray: {}[] = [];
        questions.forEach((question) => {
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
        } (${count})`;
        result.questions_count = count;
        result.hub_page_link = `/questions/${category?.slug || ""}`;
        result.hub_page_links = Object.fromEntries(
          Object.entries(hub_page_links).slice(0, 4)
        );
        result.questions = questionsArray;
      }

      return result;
    } catch (error: any) {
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

          result.label = `Cost Of Related Treatments In Country`;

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
    is_new: any,
    doctorId
  ) {
    try {
      const answers = await this.questionAnswerRepo.getAnswersOfQuestion(
        questionId,
        pageOptionsDto,
        is_new
      );

      if (answers) {
        let data = await Promise.all(
          answers.data.map(async (obj) => {
            const isAnswerUpvoted =
              await this.questionAnswerRepo.isAnswerUpvoted(obj.id, doctorId);
            let author: any = {};

            if (obj.author_type === "Employee") {
              author = await this.employeeRepo.getEmployeeById(obj.author_id);
            } else {
              author = await this.docRepo.getDoctorById(obj.author_id);
            }

            const doctorSpecializations =
              obj.author_type === "Doctor"
                ? await this.doctorRepo.getDoctorSpecializations(author?.id)
                : null;
            const specializations = doctorSpecializations?.map(
              (specialization) => {
                return specialization?.name;
              }
            );
            const upvotes = (
              await this.questionAnswerRepo.getUpvoteCount(obj.id)
            )?.upvote_count;

            const downvotes = (
              await this.questionAnswerRepo.getUpvoteCount(obj.id)
            )?.downvote_count;
            let averageRating: number = 0;
            if (upvotes > 0 || downvotes > 0) {
              averageRating =
                (upvotes * 5 + downvotes * 1) / (upvotes + downvotes);
              averageRating = parseFloat(averageRating.toFixed(1));
            }

            return {
              id: obj.id,
              body: obj.body,
              answer_string: obj.body.replace(/<\/?[^>]+(>|$)/g, ""),
              last_update_text: `Answered on ${formatDate(
                new Date(obj.updated_at)
              )}`,
              date: obj.updated_at,
              upvote_count: upvotes,
              ratings: {
                rating_count: upvotes + downvotes || 0,
                average_rating: averageRating || 0,
              },
              author: {
                id: author?.id,
                author_type: obj?.author_type,
                full_name:
                  obj.author_type === "Doctor"
                    ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                    : `${author?.first_name} ${author?.last_name}`,
                bio: null,
                slug: (author?.status_id && author?.slug) || null,
                status_id: author?.status_id || null,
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
              is_upvoted: isAnswerUpvoted,
            };
          })
        );

        return {
          data: data,
          meta: answers.meta,
        };
      }

      return {
        data: [],
        meta: null,
      };
    } catch (error: any) {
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
            slug: categoryObj.slug,
            // {
            //   slug: categoryObj.slug,
            //   entity_type: "Category",
            // },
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
      throw error;
    }
  }

  // async questionListing(
  //   pageType: string,
  //   page: Page | undefined,
  //   xPublicUrl: string,
  //   pageOptionsDto: PageOptionsDto
  // ) {
  //   try {
  //     const categories = await this.categoryRepo.getParentCategories();
  //     const questionsDataArr: any = {};

  //     for (const categoryObj of categories) {
  //       const categorySlugObj = await this.slugRepo.getEntityBySlug(
  //         categoryObj?.slug || ""
  //       );

  //       let questionAnswers: any =
  //         await this.questionAnswerRepo.questionListing(
  //           pageOptionsDto,
  //           categorySlugObj,
  //           5
  //         );
  //       const questionsData: any = await Promise.all(
  //         questionAnswers.data.map(async (question) => {
  //           const answeredOnText = formatDate(new Date(question?.updated_at));

  //           let author: any = {};
  //           if (question.author_type === "Employee") {
  //             author = await this.employeeRepo.getEmployeeById(
  //               question.author_id
  //             );
  //           } else {
  //             author = await this.docRepo.getDoctorById(question.author_id);
  //           }
  //           const doctorSpecializations =
  //             question.author_type === "Doctor"
  //               ? await this.doctorRepo.getDoctorSpecializations(author.id)
  //               : null;
  //           const specializations = doctorSpecializations?.map(
  //             (specialization) => {
  //               return specialization?.name;
  //             }
  //           );
  //           return {
  //             id: question.id,
  //             title: question.title,
  //             body: question.body,
  //             slug: question.slug,
  //             anonymity: question.anonymity === 1 ? true : false,
  //             meta_text:
  //               question.patient_age && question.patient_gender
  //                 ? `${`${question.patient_gender} | ${question.patient_age}`}`
  //                 : null,
  //             answers_count: question.answers_count,
  //             categories: question?.category,
  //             top_answer: {
  //               body: question.answer_body,
  //               last_update_text: answeredOnText
  //                 ? `Answered on ${answeredOnText}`
  //                 : null,
  //               author: {
  //                 author_type: question.author_type,
  //                 full_name:
  //                   question.author_type === "Doctor"
  //                     ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
  //                     : `${author?.first_name} ${author?.last_name}`,
  //                 bio: null,
  //                 slug: (author?.status_id && author?.slug) || null,
  //                 url:
  //                   author?.status_id && author?.slug
  //                     ? `/doctor/${author?.slug}`
  //                     : null,
  //                 phone: author?.phone || null,
  //                 experience:
  //                   this.getDoctorExperience(author?.start_year) || null,
  //                 display_picture: author?.media
  //                   ? {
  //                       url: getImageUrl(
  //                         author?.media,
  //                         "doctor_profile_desktop"
  //                       ),
  //                       alt_text: `${author?.title_name} ${author?.first_name} ${author?.last_name}'s profile picture`,
  //                     }
  //                   : {
  //                       url: null,
  //                       alt_text: `${author?.first_name} ${author?.last_name}'s profile picture`,
  //                     },
  //                 specializations: specializations,
  //               },
  //             },
  //           };
  //         })
  //       );
  //       questionsDataArr[`${categoryObj?.name}`] = questionsData;
  //     }

  //     const allQuestionsLength =
  //       await this.questionAnswerRepo.getAllQuestionsLength();

  //     const result = {
  //       questions: questionsDataArr,
  //       category_ids: [],
  //       pinned_questions: page?.meta_data?.pinned_questions || null,
  //       listing_type: pageType,
  //       title: "Ask a Doctor Online FREE Questions on WhatsApp | ClinicSpots",
  //       description:
  //         "Talk to the best doctors online in India. Get free opinions for any medical issues. Ask free medical questions on WhatsApp and receive helpful health advice from the top doctors in India.",
  //       robots: this.robots(),
  //       canonical_url: getCanonicalUrl(xPublicUrl, "", pageOptionsDto),
  //       page_heading:
  //         page?.meta_data?.page_heading || "Healthcare & Treatments",
  //       bottom_content: page?.meta_data?.bottom_content || null,
  //       total_questions_text: `${allQuestionsLength} questions answered by doctors & treatment decisions assisted by team clinicspots.`,
  //       hospital_link: {
  //         label: "BEST HOSPITALS IN INDIA",
  //         url: "/hospitals",
  //       },
  //       breadcrumbs: {
  //         Home: "/",
  //         Questions: "/questions",
  //       },
  //       lead_form_source: {
  //         category_id: null,
  //         specialization_id: null,
  //         service_id: null,
  //       },
  //     };
  //     return result;
  //   } catch (error: any) {
  //     throw error;
  //   }
  // }

  async questionListing(
    pageType: string,
    page: Page | undefined,
    xPublicUrl: string,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      let questionAnswers: any = await this.questionAnswerRepo.questionListing(
        pageOptionsDto
      );

      const questionsData: any = await Promise.all(
        questionAnswers.data.map(async (question) => {
          const answeredOnText = formatDate(new Date(question?.updated_at));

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
              upvotes: question.upvotes,
              downvotes: question.downvotes,
              author: {
                author_type: question.author_type,
                full_name:
                  question.author_type === "Doctor"
                    ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                    : `${author?.first_name} ${author?.last_name}`,
                bio: null,
                status_id: author?.status_id || null,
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
        robots: this.robots(pageOptionsDto),
        canonical_url: getCanonicalUrl(xPublicUrl, "", pageOptionsDto),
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
        lead_form_source: {
          category_id: null,
          specialization_id: null,
          service_id: null,
        },
        // relevant_links: await this.questionAnswerRepo.getRelevantLinks(),
      };
      return result;
    } catch (error: any) {
      throw error;
    }
  }
  async getQuestionsForDoctor(filteringObj: any) {
    try {
      let questionAnswers: any =
        await this.questionAnswerRepo.getQuestionsForDoctor(filteringObj);

      let unansweredQuestions: any =
        await this.questionAnswerRepo.getQuestionsForDoctor({
          categoryIds: filteringObj.categoryIds,
        });
      questionAnswers = [...unansweredQuestions, ...questionAnswers];
      questionAnswers = questionAnswers.sort(
        (a, b) => b.created_at - a.created_at
      );
      const questionsData: any = await Promise.all(
        questionAnswers.map(async (question) => {
          const isAnswerUpvoted = await this.questionAnswerRepo.isAnswerUpvoted(
            question.answer_id,
            filteringObj.doctorId
          );
          const isQuestionBookmarked =
            await this.questionAnswerRepo.isQuestionBookmarked(
              question.id,
              filteringObj.doctorId
            );
          const answeredOnText = formatDate(new Date(question?.updated_at));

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
            is_bookmarked: isQuestionBookmarked,
            top_answer: question.answer_body
              ? {
                  id: question.answer_id,
                  body: question.answer_body,
                  last_update_text: answeredOnText
                    ? `Answered on ${answeredOnText}`
                    : null,
                  upvotes: question.upvotes,
                  downvotes: question.downvotes,
                  is_upvoted: isAnswerUpvoted,
                  author: {
                    author_type: question.author_type,
                    full_name:
                      question.author_type === "Doctor"
                        ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                        : `${author?.first_name} ${author?.last_name}`,
                    bio: null,
                    status_id: author?.status_id || null,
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
                }
              : null,
          };
        })
      );

      const result = {
        questions: questionsData,
        meta: questionAnswers.meta,
      };
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getSavedQuestions(filteringObj: any) {
    try {
      let questionAnswers: any =
        await this.questionAnswerRepo.getSavedQuestions(filteringObj);

      const questionsData: any = await Promise.all(
        questionAnswers.map(async (question) => {
          const isAnswerUpvoted = await this.questionAnswerRepo.isAnswerUpvoted(
            question.answer_id,
            filteringObj.doctorId
          );
          const isQuestionBookmarked =
            await this.questionAnswerRepo.isQuestionBookmarked(
              question.id,
              filteringObj.doctorId
            );
          const answeredOnText = formatDate(new Date(question?.updated_at));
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
            is_bookmarked: isQuestionBookmarked,
            top_answer: question.answer_body
              ? {
                  id: question.answer_id,
                  body: question.answer_body,
                  last_update_text: answeredOnText
                    ? `Answered on ${answeredOnText}`
                    : null,
                  upvotes: question.upvotes,
                  downvotes: question.downvotes,
                  is_upvoted: isAnswerUpvoted,
                  author: {
                    author_type: question.author_type,
                    full_name:
                      question.author_type === "Doctor"
                        ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                        : `${author?.first_name} ${author?.last_name}`,
                    bio: null,
                    status_id: author?.status_id || null,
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
                }
              : null,
          };
        })
      );

      const result = {
        questions: questionsData,
        meta: questionAnswers.meta,
      };
      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async questionCategoryListing(
    pageType: string,
    page: Page | undefined,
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
          const answeredOnText = formatDate(new Date(question?.updated_at));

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
        robots: this.robots(),
        canonical_url: getCanonicalUrl(xPublicUrl, "", pageOptionsDto),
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
          category_id: categorySlugObj?.sluggable_id || null,
          specialization_id: null,
          service_id: null,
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
  async getTopHospitalsInOtherCities(categoryId: number) {
    try {
      const categoryObj = await this.categoryRepo.getCategoryById(categoryId);
  
      // Predefined list of cities
      const cityNames = [
        "Delhi",
        "Chennai",
        "Bangalore",
        "Hyderabad",
        "Mumbai",
        "Pune",
        "Kolkata",
        "Ahmedabad",
        "Bhopal",
        "Chandigarh",
        "Ghaziabad",
        "Jaipur",
        "Lucknow",
        "Kanpur",
        "Mysuru",
      ];
  
      // Fetch cities and slugs from the database
      const cities = await this.cityRepo.getCitiesAndSlugsByCityNames(cityNames);
      if (!cities || cities.length === 0) {
        throw new Error("No matching cities found in the database");
      }
  
      // Map cities to create the desired links
      const links = cities.reduce((acc, city) => {
        if (city) {
          acc[`${categoryObj?.name} Hospitals in ${city.name}`] = `/hospitals/${categoryObj?.slug}/${city.slug}`;
        }
        return acc;
      }, {});
  
      return {
        label: `Top ${categoryObj?.name} Hospitals in Other Cities`,
        links,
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
      throw error;
    }
  }

  robots(meta?): string {
    if (config.env.node_env !== "production") {
      return "nofollow, noindex";
    }
    if (meta && meta?.page > 1) {
      return "follow, noindex";
    }
    return "follow, index";
  }
}
