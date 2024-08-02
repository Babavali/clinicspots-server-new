import { container } from "../loaders/container";
import {
  City,
  Facility,
  Category,
  CategoryFaq,
  Country,
  Doctor,
  Faq,
  Media,
  Page,
  Slug,
  ServiceProvider,
  SpecializationOwner,
} from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import _ from "lodash";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { getCanonicalUrl } from "../utils/canonical.util";
import {
  GetCategoryEntity,
  GetCityEntity,
  GetCountryEntity,
  GetServiceEntity,
} from "../types/GetEntity.type";
import { NotFound } from "../exceptions";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { sendRedisResponse } from "../utils/index.util";
import LooseObject from "../types/LooseObject";
import { Translation1 } from "../entity/translation1.entity";

enum LISTING_TYPE {
  CITY = "CITY",
  COUNTRY = "COUNTRY",
}
class CostService {
  protected costRepository = container.cradle.costRepository;
  protected serviceRepository = container.cradle.serviceRepository;
  protected cityRepository = container.cradle.cityRepository;
  protected countryRepository = container.cradle.countryRepository;
  protected categoryRepository = container.cradle.categoryRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected slugrepo = container.cradle.slugRepo;
  protected doctorRepo = container.cradle.doctorRepo;
  protected facilityService = container.cradle.facilityService;
  protected doctorService = container.cradle.doctorService;
  protected facilityRepo = container.cradle.facilityRepo;
  protected locationRepo = container.cradle.locationRepo;
  protected specializationRepo = container.cradle.specializationRepo;
  protected stateRepo = container.cradle.stateRepository;
  protected quesAnsService = container.cradle.quesAnsService;
  protected utilityService = container.cradle.utilityService;
  protected translationMessageBroker =
    container.cradle.translationMessageBroker;

  async costCategoryListingPage(
    customPage: Page | undefined,
    xPublicUrl: string,
    pageType: string,
    categorySlug: string,
    countrySlug: string
  ) {
    try {
      const category: GetCategoryEntity =
        await this.categoryRepository.getCategoryBySlug(categorySlug);

      const country = await this.countryRepository.getCountryBySlug(
        countrySlug
      );

      const pages: {
        service: {
          service_name: string;
          service_description: string;
          service: { media_name: string };
          cost_min: string;
          cost_max: string;
          cost_avg: string;
        };
        url: string;
      }[] = await this.costRepository.costCategoryListingPage(
        category,
        country
      );

      const result: any[] = [];
      pages.map((page) => {
        const obj: any = {};
        obj.name = page.service?.service_name;
        obj.description = page.service?.service_description;
        obj.url = page.url;
        obj.icon = {
          url: page.service?.service?.media_name
            ? getImageUrl(page.service.service.media_name)
            : null,
          alt_text: "Service Icon Image",
        };
        obj.cost = {
          min: page.service?.cost_min ? `$${page.service.cost_min}` : "N/A",
          max: page.service?.cost_max ? `$${page.service.cost_max}` : "N/A",
          avg: page.service?.cost_avg ? `$${page.service.cost_avg}` : "N/A",
        };
        result.push(obj);
      });

      return {
        cost_pages: result,
        listing_type: pageType,
        title: customPage?.title
          ? customPage?.title
          : `${category?.name} treatment cost in ${country?.name}`,
        description: customPage?.description
          ? customPage.description
          : "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?",
        page_heading: `${category?.name} treatments in ${country?.name}`,
        canonical_url: getCanonicalUrl(xPublicUrl),
        // breadcrumbs: () => {
        //   const breadcrumbs = {
        //     Home: "/",
        //     Cost: `/cost/${country.slug}`,
        //   };
        //   if (category)
        //     breadcrumbs[
        //       category.name
        //     ] = `/cost-list/${category}/${country.slug}`;
        //   return breadcrumbs;
        // },
        breadcrumbs: {
          Home: "/",
          Cost: `/cost/${country?.slug}`,
          //@ts-ignore
          [category?.name]: `/cost-list/${category}/${country.slug}`,
        },
        faqs: await this.getCostCategoryListingFaqs(category),
        related_questions:
          await this.quesAnsService.relatedQuestionsByCategoryId(category),
        countries: await this.getCountries(),
        categories: await this.CostCategoryListingCategories(),
        lead_templates:
          customPage?.meta_data?.main_content?.match(
            "/%##LEAD_FORM=([1-9][0-9]*)##%/"
          ) || [],
      };
    } catch (error) {
      throw error;
    }
  }

  async CostCategoryListingCategories() {
    try {
      return getQueryManager()
        .createQueryBuilder(Category, "category")
        .select(["category.name AS name", "slug.slug AS slug"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
        )
        .getRawMany();
    } catch (error) {
      throw error;
    }
  }

  async getCountries() {
    try {
      const countries = ["India", "Turkey", "Thailand", "United Arab Emirates"];
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COST_CATEGORY_COUNTRIES}:${countries}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getCountries.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COST, this.getCountries.name);
        const result = await getQueryManager()
          .createQueryBuilder(Country, "country")
          .select(["slug.slug AS slug", "country.name AS name"])
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_id = country.id AND slug.sluggable_type = 'Country'"
          )
          .where("country.name IN (:...countries)", { countries: countries })
          .getRawMany();

        await redisClient.set(
          `${REDIS_KEYS.COST_CATEGORY_COUNTRIES}:${countries}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getCostCategoryListingRelatedQuestions(category: GetCategoryEntity) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}`
      );
      if (cacheResults) {
        logCacheHit(
          ENTITY.COST,
          this.getCostCategoryListingRelatedQuestions.name
        );
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(
          ENTITY.COST,
          this.getCostCategoryListingRelatedQuestions.name
        );
        let questions =
          await this.costRepository.getCostCategoryListingRelatedQuestions(
            category
          );
        const length = questions.length;
        questions = questions.slice(0, 5);

        let questionsArr: any = [];
        questions.forEach((question) => {
          let obj: any = {};
          obj.body = question.body;
          obj.answers_count = question.answers_count;
          obj.slug = question.slug;
          obj.meta_text = `${question?.patient_gender} | ${question?.patient_age}`;
          obj.top_answer = {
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
                    alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
                  },
              slug: question.docSlug,
              url: `/doctor/${question.docSlug}`,
            },
          };
          questionsArr.push(obj);
        });
        const result = {
          label: `Questions & Answers ${
            category ? 'on "' + category.name + '"' : ""
          } (${length})`,
          questions_count: length,
          hub_page_link: `/questions/${category?.slug || ""}`,
          questions: questionsArr,
        };
        await redisClient.set(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );
        return result;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getCostCategoryListingFaqs(categoryData: GetCategoryEntity) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryData?.id}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getCostCategoryListingFaqs.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COST, this.getCostCategoryListingFaqs.name);
        const faq = await getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question AS question", "faq.answer AS answer"])

          .innerJoin(
            CategoryFaq,
            "catfaq",
            "catfaq.category_id = :categoryId",
            {
              categoryId: categoryData?.id,
            }
          )
          .where("faq.id = catfaq.faq_id")
          .orderBy("faq.created_at", "ASC")
          .andWhere("faq.status_id = 1")
          .limit(10)
          .getRawMany();

        const result = { label: "Frequently Asked Questions", faqs: faq };
        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS.CATEGORY_ID}#${categoryData?.id}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.TWO_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async costCountryListingPage(
    customPage: Page | undefined,
    pageType: string,
    xPublicUrl: string,
    country: string
  ) {
    try {
      country = country ? country : "india";
      const slugs = await this.slugRepo.getEntityBySlug(country);

      const countryData = await this.countryRepository.getCountryById(
        slugs?.sluggable_id
      );

      const categories = await this.costRepository.getCostCountryListingPage(
        slugs
      );

      return {
        cost_pages: categories,
        listing_type: pageType,
        title: this.getCostListingTitle(customPage, countryData!),
        description: this.getListingDescription(customPage),
        page_heading: "Cost Page",
        canonical_url: getCanonicalUrl(xPublicUrl),
        breadcrumbs: {
          Home: "/",
          Cost: "/cost",
        },
        leadTemplates: {},
      };
    } catch (error) {
      throw error;
    }
  }

  getListingDescription(customPage: Page | undefined) {
    if (customPage?.description) return customPage.description;
    return "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?";
  }

  getCostListingTitle(
    customPage: Page | undefined,
    countryData: { name: string }
  ) {
    if (customPage?.title) return customPage.title;
    if (countryData.name) {
      return "Medical treatment & surgery cost in " + countryData.name;
    }
    return "Medical treatment & surgery cost around the world";
  }

  async countryCostPage(
    customPage: Page | undefined,
    xPublicUrl: string,
    serviceSlug: string,
    countrySlug: string,
    lang_code = "en"
  ) {
    try {
      let result;
      if (
        ["ar", "de", "ru", "tr", "bn", "hi", "fr", "es", "te", "ta"].includes(
          lang_code
        )
      ) {
        const translation = await this.costRepository.getTranslatedCostPageById(
          customPage?.id,
          lang_code
        );
        result = translation?.translation;
        if (result) {
          result.is_translated = true;
          result.canonical_url = getCanonicalUrl(xPublicUrl, lang_code);
        }
      }
      if (!result) {
        const service = await this.serviceRepository.getServiceBySlug(
          serviceSlug
        );

        const country = await this.countryRepository.getCountryBySlug(
          countrySlug
        );

        const category = customPage?.meta_data?.category;

        const categoryData = await this.categoryRepository.getCategoryById(
          category?.id
        );

        const cost = await this.costRepository.getCountryCostPage(
          service?.id,
          country?.id
        );

        const internalLinkings = await Promise.all([
          this.getRelatedServiceLinks(
            service,
            LISTING_TYPE.COUNTRY,
            null,
            country
          ),
          this.getOtherServiceLinks(
            categoryData,
            service,
            LISTING_TYPE.COUNTRY,
            null,
            country
          ),
          this.getRelatedSpecializationLinks(
            categoryData,
            LISTING_TYPE.COUNTRY,
            null,
            country
          ),
          this.getRelatedFacilityBasedLinks(
            categoryData,
            LISTING_TYPE.COUNTRY,
            null,
            country
          ),
        ]);

        result = {
          id: customPage?.id,
          title: await this.getTitle(customPage, country, service),
          description: await this.getDescription(customPage, country, service),
          url: customPage?.url,
          keywords:
            !customPage?.meta_data["keywords"] && service
              ? `${service.name}, Treatment, Cost`
              : customPage?.meta_data["keywords"].join(),
          canonical_url: getCanonicalUrl(xPublicUrl),
          page_heading: await this.getPageHeading(customPage, country, service),
          related_services_cost: [],
          entities: {
            service: service?.name,
            city: null,
            country: country?.name,
          },
          service_info_page_link: {
            label: `More info on ${service?.name}`,
            //? (Is this correct link)
            link: `/info/${service?.slug}`,
          },
          doctor_listing_page_link: this.getDoctorListingPageLink(
            country,
            service
          ),
          hospital_listing_page_link: this.getHospitalListingPageLink(
            categoryData,
            country
          ),
          question_listing_page_link: await this.getQuestionListingPageLink(
            categoryData
          ),
          breadcrumbs: await this.getBreadcrumbs(
            customPage,
            service,
            categoryData,
            country
          ),
          meta_data: service?.meta_data,
          top_cities_cost: await this.getTopCitiesCost(service, country),
          keypoints: service?.meta_data?.keypoints,
          page_cost: {
            min: cost?.min ? `$${cost.min}` : null,
            max: cost?.max ? `$${cost.max}` : null,
            avg: cost?.avg ? `$${cost.avg}` : null,
          },
          top_content: customPage?.meta_data?.top_content,
          main_content: customPage?.meta_data?.main_content,
          bottom_content: customPage?.meta_data?.bottom_content,
          leadTemplates:
            customPage?.meta_data?.main_content?.match(
              /%##LEAD_FORM=([1-9][0-9]*)##%/g
            ) || [],
          cost_blocks: customPage?.meta_data?.cost_blocks,
          side_links: this.sideLinks(customPage),
          doctors_section: await this.getDoctorsSection(
            customPage,
            service,
            country
          ),
          facility_section: await this.getFacilitySection(
            customPage,
            categoryData,
            country
          ),
          faqs: await this.serviceRepository.getServiceRelatedFaqs(
            customPage?.meta_data?.path_params?.service_id
          ),
          related_questions:
            await this.quesAnsService.relatedQuestionsByCategoryId(
              categoryData
            ),
          related_blogs: await this.categoryRepository.getBlogsByCategoryId(
            categoryData?.id
          ),
          internal_linkings: internalLinkings,
          lead_form_source: {
            category_id: categoryData?.id || null,
            specialization_id: null,
            service_id: service?.id || null,
          },
          is_translated: await this.getIsCostPageTranslated(customPage?.id),
        };
        if ((await this.getIsCostPageTranslated(customPage?.id)) === false) {
          const MessageAttributes = {
            type: {
              DataType: "String",
              StringValue: "Cost",
            },
          };
          await this.translationMessageBroker.sendMessage(
            result.url,
            MessageAttributes
          );
        }
      }
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedFacilityBasedLinks(
    category: GetCategoryEntity,
    _listingType: LISTING_TYPE,
    _city: GetCityEntity,
    country: GetCountryEntity
  ) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (category?.id && country?.id) {
        const redisKey = `${REDIS_KEYS.COST_FACILITY_BASED_LINKS}:${ASSISTED_KEYS.HOSPITAL_LINKS}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getRelatedFacilityBasedLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getRelatedFacilityBasedLinks.name);
        }

        const topCities =
          await this.countryRepository.getTopCitiesHavingFacilitiesByCountryId(
            FACILITY_TYPE.HOSPITAL,
            country.id,
            category.id
          );

        if (topCities.length > 0) {
          for (let i = 0; i < topCities.length; i++) {
            const city = topCities[i];

            if (city?.id) {
              result.links[
                `${category.name} Hospitals in ${_.capitalize(city.name)}`
              ] = `/hospitals/${category.slug}/${city.slug}`;
            }
          }
        }

        result.label = `${category.name} Hospitals In Other Cities of ${country.name}`;

        await redisClient.set(redisKey, JSON.stringify(result), {
          EX: EXPIRY.SEVEN_DAYS,
        });
      }

      return result;
    } catch (error: any) {
      throw error;
    }
  }

  async getRelatedSpecializationLinksForCountry(
    category: GetCategoryEntity,
    country: GetCountryEntity
  ) {
    try {
      let result = {
        label: "",
        links: {},
      };

      if (country) {
        const redisKey = `${REDIS_KEYS.COST_RELATED_SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(
            ENTITY.COST,
            this.getRelatedSpecializationLinksForCountry.name
          );

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(
            ENTITY.COST,
            this.getRelatedSpecializationLinksForCountry.name
          );

          const specializationIds =
            await this.categoryRepository.getSpecializationIdsByCategoryId(
              category?.id
            );

          const specializations =
            await this.countryRepository.getSpecializationsHavingDoctorsByCountryId(
              country?.id,
              specializationIds
            );

          specializations.forEach((specialization) => {
            if (specialization && country)
              result.links[
                `${specialization.name}s in ${country.name}`
              ] = `/${specialization.slug}/${country.slug}`;
          });

          result.label = `Top Related Speciality Doctors In ${country.name}`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedSpecializationLinks(
    category: GetCategoryEntity,
    listingType: LISTING_TYPE,
    _city: GetCityEntity,
    country: GetCountryEntity
  ) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (category?.id && country?.id) {
        const redisKey = `${REDIS_KEYS.COST_RELATED_SPECIALIZATION_BASED_LINKS}:${ASSISTED_KEYS.DOCTOR_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}:${ASSISTED_KEYS.COST_LISTING_TYPE}#${listingType}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getRelatedSpecializationLinks.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getRelatedSpecializationLinks.name);

          if (listingType === LISTING_TYPE.CITY) {
            const specializations =
              await this.categoryRepository.getSpecializationsByCategoryId(
                category.id
              );

            let index = 0;

            while (true) {
              const spec = specializations?.[index];

              if (spec) {
                const topCities =
                  await this.countryRepository.getTopCitiesHavingDoctorsByCountryId(
                    country?.id,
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
          } else {
            const specializations =
              await this.countryRepository.getSpecializationsHavingDoctorsByCategoryIdCountryId(
                category.id,
                country?.id
              );

            for (let index = 0; index < specializations.length; index++) {
              const spec = specializations[index];

              if (spec && country?.id)
                result.links[
                  `${spec.name} in ${_.capitalize(country.name)}`
                ] = `/${spec.slug}/${country.slug}`;

              if (Object.keys(result.links).length >= 10) break;
            }
          }

          result.label = `Top Related Speciality Doctors In ${country.name}`;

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

  async getOtherServiceLinks(
    category: GetCategoryEntity,
    service: GetServiceEntity,
    listingType: LISTING_TYPE,
    city: GetCityEntity,
    country: GetCountryEntity
  ) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (country?.id && category?.id) {
        let redisKey = `${REDIS_KEYS.COST_OTHER_SERVICE_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COST_LISTING_TYPE}#${listingType}`;

        if (city?.id) redisKey += `:${ASSISTED_KEYS.CITY_ID}#${city.id}`;

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getOtherServiceLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getOtherServiceLinks.name);

          const parentCat =
            await this.categoryRepository.getParentCategoryByCategoryId(
              category.id
            );

          let categories = [category];

          if (parentCat) categories.push(parentCat);

          for (let index = 0; index < categories.length; index++) {
            const category = categories[index];
            if (category) {
              let serviceIds =
                await this.categoryRepository.getServiceIdsByCategoryIds([
                  category.id,
                ]);

              serviceIds = serviceIds.filter((serId) => {
                return serId != service?.id;
              });

              let costPages =
                listingType === LISTING_TYPE.CITY
                  ? await this.cityRepository.getCostPagesByCityId(
                      city?.id,
                      serviceIds
                    )
                  : await this.countryRepository.getCostPagesByCountryId(
                      country.id,
                      serviceIds
                    );

              for (let index = 0; index < costPages.length; index++) {
                const costPage = costPages[index];
                if (costPage) {
                  if (
                    listingType === LISTING_TYPE.CITY &&
                    costPage.location_name !== city?.name
                  )
                    continue;

                  result.links[
                    `${costPage.name} Cost in ${costPage.location_name}`
                  ] = `${costPage.slug}`;
                }

                if (Object.keys(result.links).length >= 10) break;
              }
            }

            if (Object.keys(result.links).length >= 10) break;
          }

          result.label = `Cost Of Related Treatments In ${
            city?.name || country.name
          }`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedServiceLinks(
    service: GetServiceEntity,
    listingType: LISTING_TYPE,
    city: GetCityEntity,
    country: GetCountryEntity
  ) {
    try {
      let result: { label: string; links: LooseObject } = {
        label: "",
        links: {},
      };

      if (country?.id && service?.id) {
        let redisKey = `${REDIS_KEYS.COST_SERVICE_BASED_LINKS}:${ASSISTED_KEYS.COST_LISTING_TYPE}#${listingType}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}`;

        if (city?.id) {
          redisKey += `:${ASSISTED_KEYS.CITY_ID}#${city.id}`;
        }

        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getRelatedServiceLinks.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getRelatedServiceLinks.name);

          let costPages =
            await this.countryRepository.getTopCitiesCostPagesByCountryId(
              country.id,
              [service.id]
            );

          costPages.forEach((costPage) => {
            if (costPage)
              if (
                listingType === LISTING_TYPE.CITY &&
                costPage.location_name !== city?.name
              ) {
                {
                  result.links[
                    `${costPage.name} Cost in ${costPage.location_name}`
                  ] = `${costPage.slug}`;
                }
              } else if (listingType === LISTING_TYPE.COUNTRY) {
                result.links[
                  `${costPage.name} Cost in ${costPage.location_name}`
                ] = `${costPage.slug}`;
              }
          });

          result.label = `${service?.name} Cost In Other Top Cities.`;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedFaqs(cityCostSlug: string | undefined, faqs: LooseObject) {
    try {
      let result: {
        label: string;
        data: { question: string; answer: string }[];
      } = {
        label: "Related Frequently Asked Questions",
        data: [],
      };

      const redisKey = `${REDIS_KEYS.COST_CITY_RELATED_FAQS}:${ASSISTED_KEYS.CITY_COST_SLUG}:${cityCostSlug}`;

      const cacheResults = await redisClient.get(redisKey);

      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getRelatedFaqs.name);

        return sendRedisResponse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COST, this.getRelatedFaqs.name);

        if (faqs?.faqs?.length > 0) {
          const faqsArr = faqs?.faqs[0];

          if (Object.keys(faqsArr)?.length > 0) {
            const faqIds = _.map(faqsArr, "id");

            const Faqs = await getQueryManager()
              .createQueryBuilder(Faq, "faq")
              .select(["faq.question AS question", "faq.answer AS answer"])
              .where("faq.id IN (:...faqIds)", { faqIds })
              .getRawMany();

            if (Faqs) {
              const mappedFaqs = Faqs.map((faq) => {
                return {
                  question: faq.question,
                  answer: faq.answer,
                };
              });

              result.data =
                Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [];

              await redisClient.set(redisKey, JSON.stringify(result), {
                EX: EXPIRY.SEVEN_DAYS,
              });
            }
          }
        }

        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  sideLinks(customPage: Page | undefined) {
    const sideLinks = {
      label: customPage?.meta_data?.side_links?.label ?? "Relevant Searches",
      links: {},
    };

    if (customPage?.meta_data?.side_links) {
      for (const [link, label] of Object.entries(
        customPage?.meta_data.side_links.links
      )) {
        sideLinks.links[`${label}`] = link;
      }
    }
    return sideLinks;
  }

  async cityCostPage(
    customPage: Page | undefined,
    xPublicUrl: string,
    serviceSlug: string,
    countrySlug: string,
    citySlug: string,
    lang_code = "en"
  ) {
    try {
      let result;
      if (
        ["ar", "de", "ru", "tr", "bn", "hi", "fr", "es", "te", "ta"].includes(
          lang_code
        )
      ) {
        const translation = await this.costRepository.getTranslatedCostPageById(
          customPage?.id,
          lang_code
        );
        result = translation?.translation;
        if (result) {
          result.is_translated = true;
        }
      }
      if (!result) {
        const service = await this.serviceRepository.getServiceBySlug(
          serviceSlug
        );
        const city = await this.cityRepository.getCityBySlug(citySlug);
        const country = await this.countryRepository.getCountryBySlug(
          countrySlug
        );
        const category = customPage?.meta_data?.category;
        const categoryData = await this.categoryRepository.getCategoryById(
          category?.id
        );

        const cost = await this.serviceRepository.getCityCostPageByServiceId(
          city?.id,
          service?.id
        );

        if (!cost) throw new NotFound({ message: "Page not found" });

        const internalLinkings = await Promise.all([
          this.getRelatedServiceLinks(
            service,
            LISTING_TYPE.CITY,
            city,
            country
          ),
          this.getOtherServiceLinks(
            categoryData,
            service,
            LISTING_TYPE.CITY,
            city,
            country
          ),
          this.getRelatedSpecializationLinks(
            categoryData,
            LISTING_TYPE.CITY,
            city,
            country
          ),
          this.getRelatedFacilityBasedLinks(
            categoryData,
            LISTING_TYPE.CITY,
            city,
            country
          ),
        ]);

        result = {
          id: customPage?.id,
          title: await this.getTitle(customPage, country, service, city),
          description: await this.getDescription(
            customPage,
            country,
            service,
            city
          ),
          url: customPage?.url,
          keywords: !customPage?.meta_data["keywords"]
            ? "Treatment, Cost"
            : customPage.meta_data["keywords"].join(),
          canonical_url: getCanonicalUrl(xPublicUrl),
          page_heading: await this.getPageHeading(
            customPage,
            country,
            service,
            city
          ),
          meta_data: service?.meta_data,
          keypoints: service?.meta_data?.keypoints,
          entities: {
            service: serviceSlug || null,
            city: city,
            country: country,
          },
          service_info_page_link: {
            label: `More info on ${service?.name}`,
            link: `/info/${serviceSlug}`,
          },
          related_services_cost: [],
          doctor_listing_page_link: this.getDoctorListingPageLink(
            country,
            service,
            city
          ),
          hospital_listing_page_link: this.getHospitalListingPageLink(
            categoryData,
            country,
            city
          ),
          question_listing_page_link: await this.getQuestionListingPageLink(
            categoryData
          ),
          breadcrumbs: await this.getBreadcrumbs(
            customPage,
            service,
            categoryData,
            country
          ),
          top_cities_cost: await this.getTopCitiesCost(service, country),
          page_cost: {
            min: cost.min ? `$${cost.min}` : null,
            max: cost.max ? `$${cost.max}` : null,
            avg: cost.avg ? `$${cost.avg}` : null,
          },
          top_content: customPage?.meta_data?.top_content,
          main_content: customPage?.meta_data?.main_content,
          bottom_content: customPage?.meta_data?.bottom_content,
          leadTemplates:
            customPage?.meta_data?.main_content?.match(
              "/%##LEAD_FORM=([1-9][0-9]*)##%/"
            ) || [],
          cost_blocks: customPage?.meta_data?.cost_blocks,
          doctors_section: await this.getDoctorsSection(
            customPage,
            service,
            country,
            city
          ),
          facility_section: await this.getFacilitySection(
            customPage,
            categoryData,
            country,
            city
          ),
          related_faqs: await this.getRelatedFaqs(
            customPage?.url,
            customPage?.meta_data
          ),
          related_questions:
            await this.quesAnsService.relatedQuestionsByCategoryId(
              categoryData
            ),
          related_blogs: await this.categoryRepository.getBlogsByCategoryId(
            categoryData?.id
          ),
          internal_linkings: internalLinkings,
          lead_form_source: {
            category_id: categoryData?.id || null,
            specialization_id: null,
            service_id: service?.id || null,
          },
          is_translated: await this.getIsCostPageTranslated(customPage?.id),
        };
        if ((await this.getIsCostPageTranslated(customPage?.id)) === false) {
          const MessageAttributes = {
            type: {
              DataType: "String",
              StringValue: "Cost",
            },
          };
          await this.translationMessageBroker.sendMessage(
            result.url,
            MessageAttributes
          );
        }
      }
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getFacilitySection(
    customPage: Page | undefined,
    category: GetCategoryEntity,
    country: GetCountryEntity,
    city?: GetCityEntity
  ) {
    try {
      let cacheResults;
      if (category && country) {
        let redisKey = `${REDIS_KEYS.COST_FACILITY_SECTION}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`;

        if (city) {
          redisKey += `:${ASSISTED_KEYS.CITY_ID}#${city.id}`;
        }

        cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getFacilitySection.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getFacilitySection.name);

          let title: string = "";
          let viewMoreLink: string = "";
          let cityLinks: { [key: string]: string } = {};
          let facilities: any = [];

          if (city) {
            title = `Top ${category.name} Hospitals in ${country.name}, ${city.name}`;
            viewMoreLink = `/hospitals/${category.slug}/${city.slug}`;
          } else {
            title = `Top ${category.name} Hospitals in ${country.name}`;
            viewMoreLink = `/hospitals/${category.slug}/${country.slug}`;
          }
          const specializationIds =
            await this.categoryRepository.getSpecializationIdsByCategoryId(
              category.id
            );

          const cityIds =
            customPage?.meta_data["facilities_section"]["city_ids"];

          const customFacilities =
            customPage?.meta_data["facilities_section"]["facilities"]
              ?.map((facility) => facility?.id || facility)
              .filter((id) => id !== null) || [];

          const customFacilityListing = await getQueryManager()
            .createQueryBuilder(Page, "page")
            .select("page.meta_data")
            .where({
              url: viewMoreLink,
              type: "custom_facility_listing",
              is_active: 1,
            })
            .getRawOne();

          this.utilityService.parseJSONFields(customFacilityListing);

          let custom_facility_listing_ids = [];

          if (customFacilityListing) {
            custom_facility_listing_ids =
              customFacilityListing?.meta_data?.ordered_facilities
                ?.map((facility) => facility?.id || facility)
                .filter((id) => id !== null);
          }

          const cities = await getQueryManager()
            .createQueryBuilder(City, "city")
            .select(["city.id AS id, city.name AS name, slug.slug AS slug "])
            .leftJoin(
              Slug,
              "slug",
              "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
            )
            .whereInIds(cityIds)
            .limit(5)
            .getRawMany();

          cities.forEach((city) => {
            cityLinks[city.name] = `/hospitals/${category.slug}/${city.slug}`;
          });

          let queryBuilder: any = getQueryManager()
            .createQueryBuilder(Facility, "facility")
            .select([
              "facility.id AS id",
              "facility.name AS name",
              "facility.area_id AS area_id",
              "area.name AS area_name",
              "facility.city_id AS city_id",
              "slug.slug AS fac_slug",
              "city.name AS city_name",
              "media.name AS media",
            ])
            .leftJoin(
              Slug,
              "slug",
              "slug.sluggable_type = 'Facility' AND slug.sluggable_id = facility.id"
            )
            .leftJoinAndSelect("facility.area", "area")
            .leftJoin(
              "facility.media",
              "media",
              "media.entity_id = facility.id AND media.entity_type = 'Facility'"
            )
            .leftJoinAndSelect("facility.city", "city")
            .innerJoin(
              SpecializationOwner,
              "specOwner",
              "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility'"
            )
            .where(
              "facility.status_id = :statusId AND facility.type = 'Hospital'",
              { statusId: 1 }
            );
          if (specializationIds.length > 0) {
            queryBuilder.andWhere(
              "specOwner.specialization_id IN (:...specIds)",
              {
                specIds: specializationIds,
              }
            );
          }
          if (
            custom_facility_listing_ids &&
            custom_facility_listing_ids?.length > 0
          ) {
            queryBuilder.orWhere("facility.id IN (:...ids)", {
              ids: custom_facility_listing_ids,
            });
          } else if (customFacilities && customFacilities?.length > 0) {
            queryBuilder
              .orderBy(`field(facility.id, ${customFacilities})`)
              .andWhere("facility.id IN (:...ids)", {
                ids: customFacilities,
              });
          }
          queryBuilder = await queryBuilder.limit(3).getRawMany();

          const uniqueIds = new Set<number>();

          queryBuilder = queryBuilder.filter((obj) => {
            if (!uniqueIds.has(obj.id)) {
              uniqueIds.add(obj.id);
              return true;
            }
            return false;
          });

          if (
            !queryBuilder ||
            queryBuilder.length == 0 ||
            queryBuilder.length <= 2
          ) {
            facilities = getQueryManager()
              .createQueryBuilder(Facility, "facility")
              .select([
                "facility.id AS id",
                "facility.name AS name",
                "facility.area_id AS area_id",
                "area.name AS area_name",
                "facility.city_id AS city_id",
                "slug.slug AS fac_slug",
                "city.name AS city_name",
                "media.name AS media",
              ])
              .leftJoin(
                Slug,
                "slug",
                "slug.sluggable_type = 'Facility' AND slug.sluggable_id = facility.id"
              )
              .leftJoinAndSelect("facility.area", "area")
              .leftJoin(
                "facility.media",
                "media",
                "media.entity_id = facility.id AND media.entity_type = 'Facility'"
              )
              .leftJoinAndSelect("facility.city", "city")
              .innerJoin(
                SpecializationOwner,
                "specOwner",
                "specOwner.specialization_owners_id = facility.id AND specOwner.specialization_owners_type = 'Facility'"
              )
              .where(
                "facility.status_id = :statusId AND facility.type = 'Hospital'",
                { statusId: 1 }
              );
            if (specializationIds.length > 0) {
              facilities.andWhere(
                "specOwner.specialization_id IN (:...specIds)",
                {
                  specIds: specializationIds,
                }
              );
            }
            facilities = await facilities.limit(6).getRawMany();

            const uniqueIds = new Set<number>();

            facilities = facilities.filter((obj) => {
              if (!uniqueIds.has(obj.id)) {
                uniqueIds.add(obj.id);
                return true;
              }
              return false;
            });
          }

          facilities = [
            ...queryBuilder,
            ...facilities?.filter((item) => !queryBuilder.includes(item)),
          ];
          facilities = facilities.slice(0, 3);
          let result: any = [];
          facilities.forEach((facility) => {
            result.push({
              name: `${facility.name}`,
              slug: `${facility.fac_slug}`,
              url: `/hospital/${facility.fac_slug}`,
              location: `${facility.area_name}, ${facility.city_name}`,
              logo: facility?.media
                ? {
                    url: getImageUrl(
                      facility?.media,
                      "facility_profile_desktop"
                    ),
                    alt_text: `${facility?.name}'s logo`,
                  }
                : {
                    url: null,
                    alt_text: `${facility?.name}'s logo`,
                  },
            });
          });
          const section = {
            title: title,
            view_more_link: viewMoreLink,
            city_links: cityLinks,
            facilities: result,
          };

          await redisClient.set(redisKey, JSON.stringify(section), {
            EX: EXPIRY.SEVEN_DAYS,
          });

          return section;
        }
      }
    } catch (error) {
      throw error;
    }
  }

  async getTopCitiesCost(service: GetServiceEntity, country: GetCountryEntity) {
    try {
      const topCitiesCost = await this.costRepository.getTopCitiesCost(
        country?.id,
        service?.id
      );

      let result: {
        name: string;
        cost_page_url: string | null;
        cost: {
          min: string;
          max: string;
          avg: string;
        };
      }[] = [];

      topCitiesCost.forEach((cityCost) => {
        if (service && country)
          result.push({
            name: cityCost.name,
            cost_page_url: cityCost.page_id
              ? `/cost/${service.slug}/${country.slug}/${cityCost.city_slug}`
              : null,
            cost: {
              min: `$${cityCost.min}`,
              max: `$${cityCost.max}`,
              avg: `$${cityCost.avg}`,
            },
          });
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getDoctorsSection(
    customPage: Page | undefined,
    service: GetServiceEntity,
    country: GetCountryEntity,
    city?: GetCityEntity
  ) {
    try {
      if (service && country) {
        let redisKey = `${REDIS_KEYS.COST_DOCTOR_SECTION}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`;

        if (city) {
          redisKey += `:${ASSISTED_KEYS.CITY_ID}#${city?.id}`;
        }

        const cacheResults = await redisClient.get(redisKey);
        if (cacheResults) {
          logCacheHit(ENTITY.COST, this.getDoctorsSection.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.COST, this.getDoctorsSection.name);

          let title: string = "";
          let viewMoreLink: string = "";
          let cityLinks: { [key: string]: string } = {};
          let doctors: any = [];

          if (city?.slug) {
            title = `Top ${service.name} Doctors in ${country.name}, ${city.name}`;
            viewMoreLink = `/${service.slug}/${city.slug}`;
          } else {
            title = `Top ${service.name} Doctors in ${country.name}`;
            viewMoreLink = `/${service.slug}/${country.slug}`;
          }

          if (customPage?.meta_data?.doctors_section?.city_ids.length > 0) {
            const cities = await this.cityRepository.getCityObjByCityIds(
              customPage?.meta_data?.doctors_section?.city_ids
            );

            cities.forEach((city) => {
              cityLinks[city.name] = `/${service.slug}/${city.city_slug}`;
            });
          }

          let customDoctors;
          customDoctors =
            customPage?.meta_data["doctors_section"]["doctors"]
              ?.map((doctor) => doctor?.id || doctor)
              .filter((id) => id !== null) || [];
          customDoctors = customDoctors.filter((doctor) => doctor !== null);

          const customDoctorListing = await getQueryManager()
            .createQueryBuilder(Page, "page")
            .select("page.meta_data")
            .where({
              url: viewMoreLink,
              type: "custom_doctor_listing",
              is_active: 1,
            })
            .getRawOne();
          this.utilityService.parseJSONFields(customDoctorListing);

          let custom_doctor_listing_ids = [];

          if (customDoctorListing) {
            custom_doctor_listing_ids =
              customDoctorListing?.meta_data?.ordered_doctors
                .map((doctor) => doctor?.id || doctor) // Replace null values with doctor if id is null
                .filter((id) => id !== null); // Filter out null values
          }

          let queryBuilder: any;

          if (
            custom_doctor_listing_ids &&
            custom_doctor_listing_ids?.length > 0
          ) {
            queryBuilder = await getQueryManager()
              .createQueryBuilder(Doctor, "doctor")
              .select([
                "doctor.id",
                "doctor.title_name AS titleName",
                "doctor.first_name AS firstName",
                "doctor.last_name AS lastName",
                "doctor.gender",
                "doctor.autogenerated_bio",
                "doctor.bio",
                "doctor.start_year",
                "slug.slug AS doc_slug",
                "media.name AS media",
              ])
              .innerJoin(
                Slug,
                "slug",
                "slug.sluggable_type = 'Doctor' AND slug.sluggable_id = doctor.id"
              )
              .leftJoin(
                Media,
                "media",
                "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
              )
              .where("doctor.status_id = 1")
              .orWhere("doctor.id IN (:...ids)", {
                ids: custom_doctor_listing_ids,
              })
              .groupBy("doctor.id")
              .limit(3)
              .getRawMany();
          } else if (customDoctors && customDoctors?.length > 0) {
            queryBuilder = await getQueryManager()
              .createQueryBuilder(Doctor, "doctor")
              .select([
                "doctor.id",
                "doctor.title_name AS titleName",
                "doctor.first_name AS firstName",
                "doctor.last_name AS lastName",
                "doctor.gender",
                "doctor.autogenerated_bio",
                "doctor.bio",
                "doctor.start_year",
                "slug.slug AS doc_slug",
                "media.name AS media",
              ])
              .innerJoin(
                Slug,
                "slug",
                "slug.sluggable_type = 'Doctor' AND slug.sluggable_id = doctor.id"
              )
              .leftJoin(
                Media,
                "media",
                "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
              )
              .where("doctor.status_id = 1")
              .orderBy(`field(doctor.id, ${customDoctors})`)
              .andWhere("doctor.id IN (:...ids)", {
                ids: customDoctors,
              })
              .groupBy("doctor.id")
              .limit(3)
              .getRawMany();
          }

          if (!queryBuilder || queryBuilder.length < 3) {
            doctors = getQueryManager()
              .createQueryBuilder(Doctor, "doctor")
              .select([
                "doctor.id",
                "doctor.title_name AS titleName",
                "doctor.first_name AS firstName",
                "doctor.last_name AS lastName",
                "doctor.gender",
                "doctor.autogenerated_bio",
                "doctor.bio",
                "doctor.start_year",
                "slug.slug AS doc_slug",
                "media.name AS media",
              ])
              .innerJoin(
                ServiceProvider,
                "service",
                "service.service_providers_type = 'Doctor' AND service.service_providers_id = doctor.id"
              )
              .innerJoin(
                Slug,
                "slug",
                "slug.sluggable_type = 'Doctor' AND slug.sluggable_id = doctor.id"
              )
              .leftJoin(
                Media,
                "media",
                "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
              )
              .where("doctor.status_id = 1")
              .andWhere("service.service_id = :serviceId", {
                serviceId: service.id,
              });
            doctors = await doctors.limit(6).getRawMany();
          }

          if (queryBuilder) {
            doctors = [
              ...queryBuilder,
              ...doctors.filter((item) => !queryBuilder.includes(item)),
            ];
          }

          doctors = doctors.slice(0, 3);
          let result: any = [];
          const date = new Date();
          let currentYear = date.getFullYear();

          doctors.forEach((doctor: any) => {
            result.push({
              full_name: `${
                doctor.titleName +
                " " +
                doctor.firstName +
                " " +
                doctor.lastName
              }`,
              slug: `${doctor.doc_slug}`,
              url: `/doctor/${doctor.doc_slug}`,
              bio: `${doctor.doctor_bio}`,
              gender: `${doctor.doctor_gender || null}`,
              experience: `${
                currentYear - doctor.doctor_start_year
              } years of experience`,
              display_picture: doctor?.media
                ? {
                    url: getImageUrl(doctor.media, "doctor_listing_desktop"),
                    alt_text: `${doctor.firstName}'s logo`,
                  }
                : {
                    url: null,
                    alt_text: `${doctor.firstName}'s logo`,
                  },
            });
          });
          result = _.uniqBy(result, "slug");
          const section = {
            title: title,
            view_more_link: viewMoreLink,
            city_links: cityLinks,
            doctors: result,
          };

          await redisClient.set(redisKey, JSON.stringify(section), {
            EX: EXPIRY.SEVEN_DAYS,
          });

          return section;
        }
      }

      return null;
    } catch (error) {
      throw error;
    }
  }

  async getBreadcrumbs(
    customPage: Page | undefined,
    service: GetServiceEntity,
    category: GetCategoryEntity,
    country: GetCountryEntity
  ) {
    try {
      if (service && country && category) {
        const treatmentText = service.name.includes("Treatment")
          ? ""
          : " Treatment";
        return {
          Home: "/",
          Cost: `/cost/${country.slug}`,
          [`${category.name}`]: `/cost-list/${category?.slug}/${country.slug}`,
          [`${service.name}${treatmentText}`]: customPage?.url,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async getTitle(
    customPage: Page | undefined,
    country: GetCountryEntity,
    service: GetServiceEntity,
    city?: GetCityEntity
  ) {
    try {
      let current_year = new Date().getFullYear();

      if (customPage?.title) {
        return `${customPage?.title} | Clinicspots ${current_year}`;
      }

      if (city && service && country) {
        return `${service.name} Treatment Cost in ${city.name}, ${country.name} | Clinicspots ${current_year}`;
      }

      if (service && country)
        return `${service.name} Treatment Cost in ${country.name} | Clinicspots ${current_year}`;
    } catch (error) {
      throw error;
    }
  }

  async getDescription(
    customPage: Page | undefined,
    country: GetCountryEntity,
    service: GetServiceEntity,
    city?: GetCityEntity
  ) {
    try {
      if (customPage?.description) {
        return customPage.description;
      }

      if (city && service && country) {
        return `Know the Cost for the Best ${service.name} Treatment in ${city.name}, ${country.name} | at Clinicspots`;
      } else if (country && service)
        return `Know the Cost for the Best ${service.name} Treatment in ${country.name} at Clinicspots.`;
    } catch (error) {
      throw error;
    }
  }

  async getPageHeading(
    customPage: Page | undefined,
    country: GetCountryEntity,
    service: GetServiceEntity,
    city?: GetCityEntity
  ) {
    if (customPage?.meta_data?.page_heading) {
      return customPage.meta_data.page_heading;
    }

    if (city && service && country) {
      return `Cost of ${service.name} Treatment in ${city.name}, ${country.name}`;
    } else if (service && country)
      return `Cost of ${service.name} Treatment in ${country.name}`;
  }

  getHospitalListingPageLink(
    category: GetCategoryEntity,
    country: GetCountryEntity,
    city?: GetCityEntity
  ): { label: string; url: string } {
    try {
      let result = {
        label: "",
        url: "",
      };

      if (city && category) {
        result.label = `${category.name} Hospitals in ${city.name}`;
        result.url = `/hospitals/${category.slug}/${city.slug}`;
      } else if (category && country) {
        result.label = `${category.name} Hospitals in ${country.name}`;
        result.url = `/hospitals/${category.slug}/${country.slug}`;
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  getDoctorListingPageLink(
    country: GetCountryEntity,
    service: GetServiceEntity,
    city?: GetCityEntity
  ) {
    try {
      let result = {
        label: "",
        url: "",
      };

      if (city && service) {
        result.label = `${service.name} Doctors in ${city.name}`;
        result.url = `/${service.slug}/${city.slug}`;
      } else if (service && country) {
        result.label = `${service.name} Doctors in ${country.name}`;
        result.url = `/${service.slug}/${country.slug}`;
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getQuestionListingPageLink(category: GetCategoryEntity) {
    if (category)
      return {
        label: `${category.name} questions asked by people`,
        link: `/questions/${category.slug}`,
      };
  }

  async getIsCostPageTranslated(costPageId: number | undefined) {
    try {
      if (costPageId) {
        const costPage = await getQueryManager()
          .createQueryBuilder(Translation1, "translation")
          .select("translation.id AS id")
          .where(
            "translation.translatable_id = :costPageId AND translation.translatable_type = 'Cost'",
            { costPageId }
          )
          .getRawOne();

        if (costPage) {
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
}

export default CostService;
