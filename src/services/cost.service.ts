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
  Cost,
  State,
} from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import _ from "lodash";
import { redisClient } from "../loaders/redis";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { ENTITY } from "../utils/enums/entity.enum";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import redis from "../plugins/redis";
import { getCanonicalUrl } from "../utils/canonical.util";
import { COUNTRY_ID } from "../utils/enums/location.enum";
import { getLastEditAttribute } from "../utils/index.util";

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
  protected internalLinking = container.cradle.internalLinking;
  protected specializationRepo = container.cradle.specializationRepo;

  async costCategoryListingPage(
    customPage: Page,
    xPublicUrl: string,
    pageType: string,
    categorySlug: string,
    countrySlug: string
  ) {
    try {
      const category: { id: number; name: string; slug: string } | undefined =
        await this.categoryRepository.getCategoryBySlug(categorySlug);

      const country: {
        id: number;
        name: string;
        slug: string;
      } = await this.countryRepository.getCountryBySlug(countrySlug);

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
          : `${category?.name} treatment cost in ${country.name}`,
        description: customPage?.description
          ? customPage.description
          : "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?",
        page_heading: `${category?.name} treatments in ${country.name}`,
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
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
          Cost: `/cost/${country.slug}`,
          //@ts-ignore
          [category?.name]: `/cost-list/${category}/${country.slug}`,
        },
        lead_form_source: {
          source: "",
          service: null,
          specialization: null,
        },
        faqs: await this.getCostCategoryListingFaqs(category),
        related_questions: await this.getCostCategoryListingRelatedQuestions(
          category
        ),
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
            EX: EXPIRY.FIVE_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getCostCategoryListingRelatedQuestions(
    category:
      | {
          id: number;
          name: string;
          slug: string;
        }
      | undefined
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.CATEGORY_NAME}:${category?.name}`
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
                    url: getImageUrl(question?.media_name, "display_picture"),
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
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS.CATEGORY_ID}#${category?.id}:${ASSISTED_KEYS.CATEGORY_NAME}:${category?.name}`,
          JSON.stringify(result),
          {
            EX: EXPIRY.FIVE_DAYS,
          }
        );
        return result;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getCostCategoryListingFaqs(categoryData: { id: number } | undefined) {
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
            EX: EXPIRY.FIVE_DAYS,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async costCountryListingPage(
    customPage: Page,
    pageType: string,
    xPublicUrl: string,
    country: string
  ) {
    try {
      country = country ? country : "india";
      const slugs: Slug = await this.slugRepo.getSlugBySlug(country);

      const countryData: {
        name: string;
      } = await this.countryRepository.getCountryById(slugs?.sluggable_id);
      const categories = await this.costRepository.getCostCountryListingPage(
        slugs
      );

      return {
        cost_pages: categories,
        listing_type: pageType,
        title: this.getCostListingTitle(customPage, countryData),
        description: this.getListingDescription(customPage),
        page_heading: "Cost Page",
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        breadcrumbs: {
          Home: "/",
          Cost: "/cost",
        },
        lead_form_source: {
          source: "",
          service: null,
          specialization: null,
        },
        leadTemplates: {},
      };
    } catch (error) {
      throw error;
    }
  }

  getListingDescription(customPage: Page) {
    if (customPage?.description) return customPage.description;
    return "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?";
  }

  getCostListingTitle(customPage: Page, countryData: { name: string }) {
    if (customPage?.title) return customPage.title;
    if (countryData.name) {
      return "Medical treatment & surgery cost in " + countryData.name;
    }
    return "Medical treatment & surgery cost around the world";
  }

  async countryCostPage(
    customPage: Page,
    xPublicUrl: string,
    serviceSlug: string,
    countrySlug: string
  ) {
    try {
      const service: {
        id: number;
        name: string;
        slug: string;
        meta_data: { [key: string]: string };
      } = await this.serviceRepository.getServiceBySlug(serviceSlug);

      const country: { id: number; name: string; slug: string } =
        await this.countryRepository.getCountryBySlug(countrySlug);

      const category: { id: number } = customPage?.meta_data?.category;

      const categoryData: {
        id: number;
        name: string;
        slug: string;
      } = category?.id
        ? await this.categoryRepository.getCategoryById(category.id)
        : null;

      const cost: {
        min: number;
        max: number;
        avg: number;
      } = await this.costRepository.getCountryCostPage(service.id, country.id);

      let result = {
        title: await this.getTitle(customPage, country, service),
        description: await this.getDescription(customPage, country, service),
        category_id: categoryData?.id || null,
        url: customPage.url,
        keywords: !customPage.meta_data["keywords"]
          ? `${service.name}, Treatment, Cost`
          : customPage?.meta_data["keywords"].join(),
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        page_heading: await this.getPageHeading(customPage, country, service),
        lead_form_source: {
          source: xPublicUrl,
          service: {
            id: service.id,
            name: service.name,
          },
          specialization: null,
        },
        related_services_cost: [],
        entities: {
          service: service.name,
          city: null,
          country: country.name,
        },
        service_info_page_link: {
          label: `More info on ${service.name}`,
          //? (Is this correct link)
          link: `/info/${service.slug}`,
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
        top_content: customPage.meta_data?.top_content,
        main_content: customPage.meta_data?.main_content,
        bottom_content: customPage.meta_data?.bottom_content,
        leadTemplates:
          customPage?.meta_data?.main_content?.match(
            /%##LEAD_FORM=([1-9][0-9]*)##%/g
          ) || [],
        cost_blocks: customPage.meta_data?.cost_blocks,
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
          customPage.meta_data?.path_params?.service_id
        ),
        related_questions: await this.getCategoryRelatedQuestions(categoryData),
        related_blogs: await this.categoryRepository.getCategoryRelatedBlogs(
          categoryData
        ),
        service_based_links: await this.getServiceRelatedLinks(
          service,
          country
        ),
        related_service_based_links: await this.getRelatedServiceLinks(
          categoryData,
          country,
          ENTITY.COUNTRY
        ),
        related_specialization_based_links:
          await this.getRelatedSpecializationLinks(categoryData, country),
        specialization_based_links:
          await this.internalLinking.getSpecializationLinksByLocation(
            country.id,
            ENTITY.COUNTRY
          ),
        category_based_links: await this.getRelatedCategoryBasedLinksForCountry(
          categoryData,
          country.id
        ),
      };
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getCategoryRelatedQuestions(category: {
    id: number;
    name: string;
    slug: string;
  }) {
    try {
      let related_questions: {
        label: string;
        questions_count: number;
        hub_page_link: string;
        questions: any[];
      } = {
        label: "",
        questions_count: 0,
        hub_page_link: "",
        questions: [],
      };

      related_questions.hub_page_link = `/questions/${category.slug}`;

      let questions = await this.categoryRepository.getCategoryRelatedQuestions(
        category
      );

      related_questions.questions_count = questions.length;
      questions = questions.slice(0, 5);
      related_questions.label = `Question and Answers on ${category.name} (${related_questions.questions_count})`;
      const length =
        related_questions.questions_count < 5
          ? related_questions.questions_count
          : 5;

      for (let i = 0; i < length; i++) {
        related_questions.questions.push({
          body: questions[i].question_body,
          slug: questions[i].question_slug,
          meta_text: `${questions[i].patient_gender} | ${questions[i].patient_age}`,
          updated_at: getLastEditAttribute(
            new Date(questions[i].top_answer[0].updated_at)
          ),
          top_answer: {
            body: questions[i].top_answer[0].body,
            author: {
              author_type: questions[i].top_answer[0].author_type,
              full_name: `${questions[i].top_answer[0].title_name} ${questions[i].top_answer[0].first_name} ${questions[i].top_answer[0].last_name}`,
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
            },

            url: `/doctor/${questions[i].top_answer[0].slug}`,
            slug: questions[i].top_answer[0].slug,
          },
        });
      }

      return related_questions;
    } catch (err: any) {
      throw err;
    }
  }

  async getRelatedCategoryBasedLinksForCity(
    category: {
      id: number;
      name: string;
      slug: string;
    },
    city_state_country: number
  ) {
    try {
      let result: LooseObject = {
        label: "Related Category Hospitals",
        links: {},
      };
      const country: { id: number } =
        await this.locationRepo.getCountryIdFromCityId(city_state_country);

      if (country?.id === COUNTRY_ID.INDIA) {
        result.links = {
          [`${category.name} Hospitals in Mumbai`]: `/hospitals/${category?.slug}/mumbai`,
          [`${category.name} Hospitals in Delhi`]: `/hospitals/${category?.slug}/delhi`,
          [`${category.name} Hospitals in Bangalore`]: `/hospitals/${category?.slug}/bangalore`,
          [`${category.name} Hospitals in Chennai`]: `/hospitals/${category?.slug}/chennai`,
          [`${category.name} Hospitals in Hyderabad`]: `/hospitals/${category?.slug}/hyderabad`,
          [`${category.name} Hospitals in Kolkata`]: `/hospitals/${category?.slug}/kolkata`,
          [`${category.name} Hospitals in Pune`]: `/hospitals/${category?.slug}/pune`,
          [`${category.name} Hospitals in Ahmedabad`]: `/hospitals/${category?.slug}/ahmedabad`,
          [`${category.name} Hospitals in Noida`]: `/hospitals/${category?.slug}/noida`,
          [`${category.name} Hospitals in Gurgaon`]: `/hospitals/${category?.slug}/gurgaon`,
        };
      }
      if (country?.id === COUNTRY_ID.TURKEY) {
        result.links = {
          [`${category.name} Hospitals in Istanbul`]: `/hospitals/${category?.slug}/istanbul`,
          [`${category.name} Hospitals in Ankara`]: `/hospitals/${category?.slug}/ankara`,
          [`${category.name} Hospitals in Antalya`]: `/hospitals/${category?.slug}/antalya`,
          [`${category.name} Hospitals in Bursa`]: `/hospitals/${category?.slug}/bursa`,
          [`${category.name} Hospitals in Izmir`]: `/hospitals/${category?.slug}/izmir`,
        };
      }
      if (country?.id === COUNTRY_ID.THAILAND) {
        result.links = {
          [`${category.name} Hospitals in Bangkok`]: `/hospitals/${category?.slug}/bangkok`,
        };
      }
      if (country?.id === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
        result.links = {
          [`${category.name} Hospitals in Abu Dhabi`]: `/hospitals/${category?.slug}/abu-dhabi`,
          [`${category.name} Hospitals in Dubai`]: `/hospitals/${category?.slug}/dubai`,
        };
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedCategoryBasedLinksForCountry(
    category: {
      id: number;
      name: string;
      slug: string;
    },
    city_state_country: number
  ) {
    try {
      let result: LooseObject = {
        label: "Related Category Hospitals",
        links: {},
      };
      if (city_state_country === COUNTRY_ID.INDIA) {
        result.links = {
          [`${category.name} Hospitals in Mumbai`]: `/hospitals/${category?.slug}/mumbai`,
          [`${category.name} Hospitals in Delhi`]: `/hospitals/${category?.slug}/delhi`,
          [`${category.name} Hospitals in Bangalore`]: `/hospitals/${category?.slug}/bangalore`,
          [`${category.name} Hospitals in Chennai`]: `/hospitals/${category?.slug}/chennai`,
          [`${category.name} Hospitals in Hyderabad`]: `/hospitals/${category?.slug}/hyderabad`,
          [`${category.name} Hospitals in Kolkata`]: `/hospitals/${category?.slug}/kolkata`,
          [`${category.name} Hospitals in Pune`]: `/hospitals/${category?.slug}/pune`,
          [`${category.name} Hospitals in Ahmedabad`]: `/hospitals/${category?.slug}/ahmedabad`,
          [`${category.name} Hospitals in Noida`]: `/hospitals/${category?.slug}/noida`,
          [`${category.name} Hospitals in Gurgaon`]: `/hospitals/${category?.slug}/gurgaon`,
        };
      }
      if (city_state_country === COUNTRY_ID.TURKEY) {
        result.links = {
          [`${category.name} Hospitals in Istanbul`]: `/hospitals/${category?.slug}/istanbul`,
          [`${category.name} Hospitals in Ankara`]: `/hospitals/${category?.slug}/ankara`,
          [`${category.name} Hospitals in Antalya`]: `/hospitals/${category?.slug}/antalya`,
          [`${category.name} Hospitals in Bursa`]: `/hospitals/${category?.slug}/bursa`,
          [`${category.name} Hospitals in Izmir`]: `/hospitals/${category?.slug}/izmir`,
        };
      }
      if (city_state_country === COUNTRY_ID.THAILAND) {
        result.links = {
          [`${category.name} Hospitals in Bangkok`]: `/hospitals/${category?.slug}/bangkok`,
        };
      }
      if (city_state_country === COUNTRY_ID.UNITED_ARAB_EMIRATES) {
        result.links = {
          [`${category.name} Hospitals in Abu Dhabi`]: `/hospitals/${category?.slug}/abu-dhabi`,
          [`${category.name} Hospitals in Dubai`]: `/hospitals/${category?.slug}/dubai`,
        };
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getCategoryBasedLinks(
    city_state_country: number,
    pageType: string,
    category: {
      id: number;
      name: string;
      slug: string;
    }
  ) {
    try {
      let result: LooseObject = {
        label: "Other Searched Category Hospitals",
        links: {},
      };
      if (pageType === ENTITY.CITY || pageType === ENTITY.AREA) {
        const cityObj: {
          country_id: number;
          city_name: string;
          slug: string;
        } = await this.locationRepo.getCityById(city_state_country);

        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepository.getCountryCategoryIds(
          cityObj?.country_id
        );
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];

        let specIds: number[] = [];
        if (categoryIds && categoryIds.length > 0)
          for (let index = 0; index < categoryIds.length; index++) {
            const element = categoryIds[index];
            specIds.push(
              ...(await this.categoryRepository.getCategorySpecializationIds(
                element
              ))
            );
          }
        // Remove duplicate specialization ids if present
        specIds = [...new Set(specIds)];
        const categoriesArr: {
          name: string;
          slug: string;
        }[] = await this.categoryRepository.getCategoryLinks(
          city_state_country,
          specIds,
          categoryIds
        );

        categoriesArr.forEach((category) => {
          result.links[
            `${category?.name} Hospitals in ${cityObj?.city_name}`
          ] = `/hospitals/${category.slug}/${cityObj?.slug}`;
        });
      } else if (pageType === ENTITY.COUNTRY) {
        const countryData: { id: number; name: string; slug: string } =
          await this.countryRepository.getCountryById(city_state_country);

        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepository.getCountryCategoryIds(countryData?.id);
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];
        if (categoryIds && categoryIds?.length > 0) {
          let categories =
            await this.categoryRepository.getCategoriesByCategoryIds(
              categoryIds
            );

          if (category?.name) {
            categories = categories.filter((item) => {
              return item !== category.id;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${countryData?.name}`
            ] = `/hospitals/${category.slug}/${countryData?.slug}`;
          });
        }
      } else if (pageType === ENTITY.STATE) {
        const countryData: { id: number; name: string; slug: string } =
          await this.locationRepo.getCountryObjFromStateId(city_state_country);

        const costPages: {
          meta_data: {
            category: {
              id: number;
            };
          };
        }[] = await this.costRepository.getCountryCategoryIds(countryData?.id);
        let categoryIds: number[] = [];
        for (const costPage of costPages) {
          if (costPage?.meta_data?.category?.id)
            categoryIds.push(costPage?.meta_data?.category?.id);
        }
        //remove duplicates from array of category ids
        categoryIds = [...new Set(categoryIds)];
        if (categoryIds && categoryIds?.length > 0) {
          let categories: {
            id: number;
            name: string;
            slug: string;
          }[] = await this.categoryRepository.getCategoriesByCategoryIds(
            categoryIds
          );
          if (category?.name) {
            categories = categories.filter((item) => {
              return item.id !== category.id;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${countryData?.name}`
            ] = `/hospitals/${category.slug}/${countryData?.slug}`;
          });
        }
      }
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedSpecializationLinksForCity(
    category: { id: number; name: string; slug: string },
    cityOrCountry: { id: number; name: string; slug: string }
  ) {
    try {
      let result: LooseObject = {
        label: "Related Specializations",
        links: {},
      };

      const cityObj: {
        country_id: number;
        city_name: string;
        slug: string;
      } = await this.locationRepo.getCityById(cityOrCountry?.id);

      const specializationIds: number[] =
        await this.categoryRepository.getCategorySpecializationIds(category.id);
      const specializations: {
        name: string;
        slug: string;
      }[] =
        await this.specializationRepo.getSpecializationsOfCityBySpecializationIds(
          cityOrCountry.id,
          specializationIds
        );
      specializations.forEach((specialization) => {
        result.links[
          `${specialization?.name}s in ${cityObj?.city_name}`
        ] = `/${specialization.slug}/${cityObj?.slug}`;
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedSpecializationLinks(
    category: { id: number; name: string; slug: string },
    cityOrCountry: { id: number; name: string; slug: string }
  ) {
    try {
      let result: LooseObject = {
        label: "Related Specializations",
        links: {},
      };
      const countryData: {
        id: number;
        name: string;
        slug: string;
      } = await this.countryRepository.getCountryById(cityOrCountry.id);

      const specializationIds: number[] =
        await this.categoryRepository.getCategorySpecializationIds(category.id);
      const specializations: {
        name: string;
        slug: string;
      }[] =
        await this.specializationRepo.getSpecializationLinksByLocationOfCountry(
          cityOrCountry.id,
          specializationIds
        );

      specializations.forEach((specialization) => {
        result.links[
          `${specialization?.name} in ${countryData?.name}`
        ] = `/${specialization.slug}/${countryData?.slug}`;
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedServiceLinks(
    category: { id: number; name: string; slug: string },
    cityOrCountry: { id: number; name: string; slug: string },
    pageType: string
  ) {
    try {
      let result: LooseObject = {
        label: "Related Services",
        links: {},
      };
      if (pageType === ENTITY.COUNTRY) {
        const countryData: {
          id: number;
          name: string;
          slug: string;
        } = await this.countryRepository.getCountryById(cityOrCountry.id);

        const serviceIds: number[] =
          await this.categoryRepository.getCategoryServiceIds(category.id);
        const services: {
          name: string;
          slug: string;
        }[] = await this.serviceRepository.getServicesBasedLinksOfCountry(
          cityOrCountry.id,
          serviceIds
        );
        services.forEach((service) => {
          result.links[
            `${service?.name} in ${countryData?.name}`
          ] = `/${service.slug}/${countryData?.slug}`;
        });
      } else {
        const cityObj: {
          country_id: number;
          city_name: string;
          slug: string;
        } = await this.locationRepo.getCityById(cityOrCountry.id);

        const serviceIds: number[] =
          await this.categoryRepository.getCategoryServiceIds(category.id);
        const services: {
          name: string;
          slug: string;
        }[] = await this.doctorRepo.getServicesOfCityByServiceIds(
          cityOrCountry.id,
          serviceIds
        );

        services.forEach((service) => {
          result.links[
            `${service?.name} in ${cityObj?.city_name}`
          ] = `/${service.slug}/${cityObj?.slug}`;
        });
      }
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getServiceRelatedLinks(
    service: { id: number; name: string; slug: string },
    country: { id: number; name: string; slug: string }
  ) {
    try {
      let result: LooseObject = {
        label: "Service in other top cities",
        links: {},
      };
      const cacheResults = await redis.get(
        `${REDIS_KEYS.SERVICE_BASED_LINKS}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getServiceRelatedLinks.name);
        result.links = JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COST, this.getServiceRelatedLinks.name);

        const serviceCities: {
          id: number;
          name: string;
          slug: string;
        }[] = await getQueryManager()
          .createQueryBuilder(Cost, "cost")
          .select(["city.id AS id", "city.name AS name", "slug.slug AS slug"])
          .innerJoin(City, "city", "city.id = cost.location_id")
          .innerJoin(
            State,
            "state",
            "state.country_id = :countryId AND city.state_id = state.id",
            { countryId: country.id }
          )
          .innerJoin(
            Slug,
            "slug",
            "slug.sluggable_type = 'City' AND slug.sluggable_id = city.id"
          )
          .where(
            "cost.costable_id = :serviceId AND cost.costable_type = 'Service' AND cost.location_type = 'City'",
            { serviceId: service.id }
          )
          .getRawMany();

        serviceCities.forEach((city) => {
          result.links[
            `${service.name} in ${city?.name}`
          ] = `/${service.slug}/${city?.slug}`;
        });
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedFaqs(faqs: any) {
    try {
      let result: LooseObject = {
        label: "Related Frequently Asked Questions",
        data: [],
      };
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_FAQS}:${ASSISTED_KEYS.CITY_COST_SLUG}:${faqs}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getRelatedFaqs.name);
        return JSON.parse(cacheResults);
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

              result = {
                label: "Related Frequently Asked Questions",
                data: Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [],
              };
              await redisClient.set(
                `${REDIS_KEYS.RELATED_FAQS}:${ASSISTED_KEYS.CITY_COST_SLUG}:${faqs}`,
                JSON.stringify(result),
                {
                  EX: EXPIRY.FIVE_DAYS,
                }
              );
              return result;
            }
          }
        }
        return {
          label: "Related Frequently Asked Questions",
          data: [],
        };
      }
    } catch (error) {
      throw error;
    }
  }

  sideLinks(customPage: Page) {
    const sideLinks = {
      label: customPage.meta_data?.side_links?.label ?? "Relevant Searches",
      links: {},
    };

    if (customPage.meta_data?.side_links) {
      for (const [link, label] of Object.entries(
        customPage?.meta_data.side_links.links
      )) {
        sideLinks.links[`${label}`] = link;
      }
    }
    return sideLinks;
  }

  async cityCostPage(
    customPage: Page,
    xPublicUrl: string,
    serviceSlug: string,
    country: string,
    city: string
  ) {
    try {
      const serviceObj: {
        id: number;
        name: string;
        slug: string;
        meta_data: { [key: string]: string };
      } = await this.serviceRepository.getServiceBySlug(serviceSlug);

      const cityData: {
        id: number;
        name: string;
        slug: string;
      } = await this.cityRepository.getCityBySlug(city);

      const countryData: {
        id: number;
        name: string;
        slug: string;
      } = await this.countryRepository.getCountryBySlug(country);

      const categoryFromMetaData = customPage?.meta_data?.category;

      const categoryData: {
        id: number;
        name: string;
        slug: string;
      } = await this.categoryRepository.getCategoryById(
        categoryFromMetaData?.id
      );

      const cost: {
        min: number;
        max: number;
        avg: number;
      } = await this.costRepository.cityCostPage(serviceSlug, country, city);

      let result = {
        title: await this.getTitle(
          customPage,
          countryData,
          serviceObj,
          cityData
        ),
        description: await this.getDescription(
          customPage,
          countryData,
          serviceObj,
          cityData
        ),
        url: customPage?.url,
        category_id: categoryData?.id ? categoryData?.id : null,
        keywords: !customPage?.meta_data["keywords"]
          ? "Treatment, Cost"
          : customPage?.meta_data["keywords"].join(),
        canonical_url: getCanonicalUrl(customPage, xPublicUrl),
        page_heading: await this.getPageHeading(
          customPage,
          countryData,
          serviceObj,
          cityData
        ),
        lead_form_source: {
          source: xPublicUrl,
          service: {
            id: serviceObj?.id,
            name: serviceObj?.name,
          },
          specialization: null,
        },
        meta_data: serviceObj?.meta_data,
        keypoints: serviceObj?.meta_data?.keypoints,
        entities: {
          service: serviceSlug ? serviceSlug : null,
          city: city ? city : null,
          country: country ? country : null,
        },
        service_info_page_link: {
          label: `More info on ${serviceObj.name}`,
          link: `/info/${serviceSlug}`,
        },
        related_services_cost: [],
        doctor_listing_page_link: this.getDoctorListingPageLink(
          countryData,
          serviceObj,
          cityData
        ),
        hospital_listing_page_link: this.getHospitalListingPageLink(
          categoryData,
          countryData,
          cityData
        ),
        question_listing_page_link: await this.getQuestionListingPageLink(
          categoryData
        ),
        breadcrumbs: await this.getBreadcrumbs(
          customPage,
          serviceObj,
          categoryData,
          countryData
        ),
        top_cities_cost: await this.getTopCitiesCost(serviceObj, countryData),
        page_cost: {
          min: cost?.min ? `$${cost.min}` : null,
          max: cost?.max ? `$${cost.max}` : null,
          avg: cost?.avg ? `$${cost.avg}` : null,
        },
        top_content: customPage?.meta_data?.top_content,
        main_content: customPage?.meta_data?.main_content,
        bottom_content: customPage?.meta_data?.bottom_content,
        leadTemplates:
          customPage?.meta_data?.main_content.match(
            "/%##LEAD_FORM=([1-9][0-9]*)##%/"
          ) || [],
        cost_blocks: customPage?.meta_data?.cost_blocks,
        doctors_section: await this.getDoctorsSection(
          customPage,
          serviceObj,
          countryData,
          cityData
        ),
        facility_section: await this.getFacilitySection(
          customPage,
          categoryData,
          countryData,
          cityData
        ),
        faqs: await this.serviceRepository.getServiceRelatedFaqs(
          customPage.meta_data?.path_params?.service_id
        ),
        related_faqs: await this.getRelatedFaqs(customPage?.meta_data),
        related_questions: await this.getCategoryRelatedQuestions(categoryData),
        related_blogs: await this.categoryRepository.getCategoryRelatedBlogs(
          categoryData
        ),
        service_based_links: await this.getServiceRelatedLinks(
          serviceObj,
          countryData
        ),
        related_service_based_links: await this.getRelatedServiceLinks(
          categoryData,
          cityData,
          ENTITY.CITY
        ),
        specialization_based_links:
          await this.getRelatedSpecializationLinksForCity(
            categoryData,
            cityData
          ),
        category_based_links: await this.getRelatedCategoryBasedLinksForCity(
          categoryData,
          cityData?.id
        ),
      };

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getFacilitySection(
    customPage: Page,
    category: {
      id: number;
      name: string;
      slug: string;
    },
    country: { id: number; name: string; slug: string },
    city: { id: number | null; name: string | null; slug: string | null } = {
      id: null,
      name: null,
      slug: null,
    }
  ) {
    try {
      let cacheResults;

      if (city.id) {
        cacheResults = await redisClient.get(
          `${REDIS_KEYS.COST_FACILITY_SECTION}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}:${ASSISTED_KEYS.CITY_ID}#${city.id}`
        );
      } else {
        cacheResults = await redisClient.get(
          `${REDIS_KEYS.COST_FACILITY_SECTION}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`
        );
      }
      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getFacilitySection.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COST, this.getFacilitySection.name);

        let title: string = "";
        let viewMoreLink: string = "";
        let cityLinks: { [key: string]: string } = {};
        let facilities: {
          name: string;
          area_name: string;
          city_name: string;
          fac_slug: string;
          media: string;
        }[] = [];

        if (city.slug) {
          title = `Top ${category.name} Hospitals in ${country.name}, ${city.name}`;
          viewMoreLink = `/hospitals/${category.slug}/${city.slug}`;
        } else {
          title = `Top ${category.name} Hospitals in ${country.name}`;
          viewMoreLink = `/hospitals/${category.slug}/${country.slug}`;
        }
        const specializationIds: number[] =
          await this.categoryRepository.getCategorySpecializationIds(
            category.id
          );

        const cityIds: number[] =
          customPage?.meta_data["facilities_section"]["city_ids"];

        const cities: {
          id: number;
          name: string;
          slug: string;
        }[] = await getQueryManager()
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

        // const customFacilities =
        //   customPage.meta_data["facilities_section"]["facilities"] || [];
        // const facilityListing = await getQueryManager()
        //   .createQueryBuilder(Page, "page")
        //   .select(["page.meta_data"])
        //   .where("page.url = :url", { url: viewMoreLink })
        //   .andWhere("page.type = :type", { type: "custom_facility_listing" })
        //   .andWhere("page.is_active = :isActive", { isActive: true })
        //   .getRawOne();

        // const facilityListingCustomFacilityIds =
        //   facilityListing?.meta_data?.ordered_facilities?.map(
        //     (facility) => facility["id"]
        //   ) || [];

        facilities = await getQueryManager()
          .createQueryBuilder(Facility, "facility")
          .select([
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
          )
          .andWhere("specOwner.specialization_id IN (:...specIds)", {
            specIds: specializationIds,
          })
          .limit(3)
          .getRawMany();

        let result: any = [];
        facilities.forEach((facility) => {
          result.push({
            name: `${facility.name}`,
            slug: `${facility.fac_slug}`,
            url: `/hospital/${facility.fac_slug}`,
            location: `${facility.area_name}, ${facility.city_name}`,
            logo: facility?.media
              ? {
                  url: getImageUrl(facility?.media, "facility_profile_desktop"),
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

        if (city.id) {
          await redisClient.set(
            `${REDIS_KEYS.COST_FACILITY_SECTION}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}:${ASSISTED_KEYS.CITY_ID}#${city.id}`,
            JSON.stringify(section),
            {
              EX: EXPIRY.THIRTY_DAYS,
            }
          );
        } else {
          await redisClient.set(
            `${REDIS_KEYS.COST_FACILITY_SECTION}:${ASSISTED_KEYS.CATEGORY_ID}#${category.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country.id}`,
            JSON.stringify(section),
            {
              EX: EXPIRY.THIRTY_DAYS,
            }
          );
        }

        return section;
      }
    } catch (error) {
      throw error;
    }
  }

  async getTopCitiesCost(
    service: { id: number; name: string; slug: string },
    country: { id: number; name: string; slug: string }
  ) {
    try {
      const topcost: {
        page_id: number;
        name: string;
        city_slug: string;
        min: string;
        max: string;
        avg: string;
      }[] = await this.costRepository.getTopCitiesCost(country, service);

      let result: {
        name: string;
        cost_page_url: string | null;
        cost: {
          min: string;
          max: string;
          avg: string;
        };
      }[] = [];

      topcost.forEach((obj) => {
        result.push({
          name: obj.name,
          cost_page_url: obj.page_id
            ? `/cost/${service.slug}/${country.slug}/${obj.city_slug}`
            : null,
          cost: {
            min: `$${obj.min}`,
            max: `$${obj.max}`,
            avg: `$${obj.avg}`,
          },
        });
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getDoctorsSection(
    customPage: Page,
    service: { id: number; name: string; slug: string },
    country: { id: number; name: string; slug: string },
    city: { id: number | null; name: string | null; slug: string | null } = {
      id: null,
      name: null,
      slug: null,
    }
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_SECTION}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country?.id}:${ASSISTED_KEYS.CITY_ID}#${city?.id}`
      );
      if (cacheResults) {
        logCacheHit(ENTITY.COST, this.getDoctorsSection.name);
        return JSON.parse(cacheResults);
      } else {
        logCacheMiss(ENTITY.COST, this.getDoctorsSection.name);

        let title: string = "";
        let viewMoreLink: string = "";
        let cityLinks: { [key: string]: string } = {};
        let doctors: any = [];

        if (city.slug) {
          title = `Top ${service.name} Doctors in ${country.name}, ${city.name}`;
          viewMoreLink = `/${service.slug}/${city.slug}`;
        } else {
          title = `Top ${service.name} Doctors in ${country.name}`;
          viewMoreLink = `/${service.slug}/${country.slug}`;
        }
        if (customPage.meta_data?.doctors_section?.city_ids.length > 0) {
          const cities = await this.cityRepository.getCityObjByCityIds(
            customPage?.meta_data?.doctors_section?.city_ids
          );

          cities.forEach((city) => {
            cityLinks[city.name] = `/${service.slug}/${city.city_slug}`;
          });
        }

        const customDoctors =
          customPage?.meta_data["doctors_section"]["doctors"]?.map(
            (doctor: { id: number }) => doctor.id
          ) || [];

        const customDoctorListing = await getQueryManager()
          .createQueryBuilder(Page, "page")
          .select("page.meta_data")
          .where({
            url: viewMoreLink,
            type: "custom_doctor_listing",
            is_active: 1,
          })
          .getRawOne();

        let custom_doctor_listing_ids = [];
        if (customDoctorListing) {
          custom_doctor_listing_ids =
            customDoctorListing?.meta_data?.ordered_doctors?.map(
              (doctor: { id: number }) => doctor.id
            );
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
              doctor.titleName + " " + doctor.firstName + " " + doctor.lastName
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
        await redisClient.set(
          `${REDIS_KEYS.DOCTOR_SECTION}:${ASSISTED_KEYS.SERVICE_ID}#${service.id}:${ASSISTED_KEYS.COUNTRY_ID}#${country?.id}:${ASSISTED_KEYS.CITY_ID}#${city?.id}`,
          JSON.stringify(section),
          {
            EX: EXPIRY.SEVEN_DAYS,
          }
        );
        return section;
      }
    } catch (error) {
      throw error;
    }
  }

  async getBreadcrumbs(
    customPage: Page,
    service: { id: number; name: string },
    category: { name: string; slug: string },
    country: { id: number; name: string; slug: string }
  ) {
    try {
      const treatmentText = service.name.includes("Treatment")
        ? ""
        : " Treatment";
      return {
        Home: "/",
        Cost: `/cost/${country.slug}`,
        [`${category.name}`]: `/cost-list/${category?.slug}/${country.slug}`,
        [`${service.name}${treatmentText}`]: customPage?.url,
      };
    } catch (error) {
      throw error;
    }
  }

  async getTitle(
    customPage: Page,
    country: {
      name: string;
    },
    service: {
      name: string;
    },
    city: {
      id: number | null;
      name: string | null;
    } = { id: null, name: null }
  ) {
    try {
      let current_year = new Date().getFullYear();

      if (customPage?.title) {
        return `${customPage?.title} | Clinicspots ${current_year}`;
      }

      if (city.id) {
        return `${service.name} Treatment Cost in ${city.name}, ${country.name} | Clinicspots ${current_year}`;
      }

      return `${service.name} Treatment Cost in ${country.name} | Clinicspots ${current_year}`;
    } catch (error) {
      throw error;
    }
  }

  async getDescription(
    customPage: Page,
    country: {
      name: string;
    },
    service: {
      name: string;
    },
    city: {
      id: number | null;
      name: string | null;
    } = { id: null, name: null }
  ) {
    try {
      if (customPage?.description) {
        return customPage?.description;
      }

      if (city.id) {
        return `Know the Cost for the Best ${service.name} Treatment in ${city.name}, ${country.name} | at Clinicspots`;
      }

      return `Know the Cost for the Best ${service.name} Treatment in ${country.name} at Clinicspots.`;
    } catch (error) {
      throw error;
    }
  }

  async getPageHeading(
    customPage: Page,
    country: {
      name: string;
    },
    service: {
      name: string;
    },
    city: {
      id: number | null;
      name: string | null;
    } = { id: null, name: null }
  ) {
    if (customPage.meta_data?.page_heading) {
      return customPage.meta_data.page_heading;
    }

    if (city.id) {
      return `Cost of ${service.name} Treatment in ${city.name}, ${country.name}`;
    }

    return `Cost of ${service.name} Treatment in ${country.name}`;
  }

  getHospitalListingPageLink(
    category: {
      name: string;
      slug: string;
    },
    country: {
      name: string;
      slug: string;
    },
    city: {
      name: string | null;
      slug: string | null;
    } = { name: null, slug: null }
  ): { label: string; url: string } {
    try {
      if (city.name) {
        return {
          label: `${category.name} Hospitals in ${city.name}`,
          url: `/hospitals/${category.slug}/${city.slug}`,
        };
      } else {
        return {
          label: `${category.name} Hospitals in ${country.name}`,
          url: `/hospitals/${category.slug}/${country.slug}`,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  getDoctorListingPageLink(
    country: {
      name: string;
      slug: string;
    },
    service: {
      name: string;
      slug: string;
    },
    city: {
      name: string | null;
      slug: string | null;
    } = { name: null, slug: null }
  ) {
    try {
      if (city.name) {
        return {
          label: `${service.name} Doctors in ${city.name}`,
          url: `/${service.slug}/${city.slug}`,
        };
      } else {
        return {
          label: `${service.name} Doctors in ${country.name}`,
          url: `/${service.slug}/${country.slug}`,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async getQuestionListingPageLink(category: { name: string; slug: string }) {
    return {
      label: `${category.name} questions asked by people`,
      link: `/questions/${category.slug}`,
    };
  }
}

export default CostService;
