import { container } from "../loaders/container";
import {
  City,
  Facility,
  Blog,
  Categorizable,
  Category,
  CategoryFaq,
  Country,
  Doctor,
  Faq,
  Media,
  Page,
  Question,
  Tag,
  Taggable,
  Slug,
  ServiceProvider,
  SpecializationOwner,
  Cost,
  State,
} from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { getImageUrl } from "./image.service";
import { getCanonicalUrl } from "./canonical.service";
import _ from "lodash";
import { redisClient } from "../loaders/redis";
import {
  ASSISTED_KEYS_ENUM,
  REDIS_KEYS,
} from "../utils/enums/redisQueryParameters.enum";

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

  async costCategoryListingPage(
    customPage: Page,
    xPublicUrl: string,
    pageType: string,
    category: string,
    country: string,
    city: string
  ) {
    try {
      let citySlugObj: any;
      const categorySlugObj: any = await this.slugRepo.getSlugBySlug(category);
      const categoryData = await this.categoryRepository.getCategoryBySlug(
        categorySlugObj.slug
      );

      const countrySlugObj: any = await this.slugRepo.getSlugBySlug(country);
      const countryData = await this.countryRepository.getCountryBySlug(
        countrySlugObj.slug
      );
      if (city) {
        citySlugObj = await this.slugRepo.getSlugBySlug(city);
      }

      const pages = await this.costRepository.costCategoryListingPage(
        categorySlugObj,
        countrySlugObj,
        citySlugObj
      );

      let res: any[] = [];
      pages.map((page) => {
        let data: any = {};
        data.name = page?.service?.service_name;
        data.description = page?.service?.service_description;
        data.url = page?.url;
        data.icon = {
          url: page?.service?.service?.media_name
            ? getImageUrl(page?.service?.service?.media_name)
            : null,
          alt_text: "Service Icon Image",
        };
        data.cost = {
          min: page?.service?.cost_min ? `$${page?.service?.cost_min}` : "N/A",
          max: page?.service?.cost_max ? `$${page?.service?.cost_max}` : "N/A",
          avg: page?.service?.cost_avg ? `$${page?.service?.cost_avg}` : "N/A",
        };
        res.push(data);
      });

      const result = {
        cost_pages: res,
        listing_type: pageType,
        title: this.getCostCategoryListingTitle(
          customPage,
          categoryData,
          countryData
        ),
        description: this.getCostCategoryListingDescription(customPage),
        page_heading: `${categoryData?.category_name} treatments in ${countryData.country_name}`,
        canonical_url: await getCanonicalUrl(customPage, xPublicUrl),
        breadcrumbs: {
          Home: "/",
          Cost: `/cost/${countrySlugObj.slug}`,
          [categoryData?.category_name]: `/cost-list/${categorySlugObj.slug}/${countrySlugObj.slug}`,
        },
        lead_form_source: {
          source: "",
          service: null,
          specialization: null,
        },
        faqs: await this.getCostCategoryListingFaqs(categoryData),
        related_questions: await this.getCostCategoryListingRelatedQuestions(
          categoryData,
          categorySlugObj.slug
        ),
        countries: await this.getCostCategoryCountries(),
        categories: await this.CostCategoryListingCategories(),
        lead_templates:
          customPage?.meta_data?.main_content?.match(
            "/%##LEAD_FORM=([1-9][0-9]*)##%/"
          ) || [],
      };

      return result;
    } catch (error) {
      throw error;
    }
  }
  //Don't remove this code, if the lead templates are not fetched using the above code then use the below code.

  // async getCostCategoryLeadTemplates() {
  //   const mainContent = customPage?.meta_data?.main_content;
  //   const leadFormRegex = /%##LEAD_FORM=([1-9][0-9]*)##%/g;
  //   const leadFormIds = mainContent?.match(leadFormRegex);
  //   const leadFormIdsArray = leadFormIds?.map((id) => {
  //     return id.replace(/%##LEAD_FORM=/g, "").replace(/##%/g, "");
  //   });
  //   let res: any[] = [];
  //   if (leadFormIds)
  //     for (const id of leadFormIdsArray) {
  //       res.push(await this.leadRepo.getLeadTemplates(id));
  //     }
  //   return res;
  // }

  async CostCategoryListingCategories() {
    try {
      const res = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select(["category.name AS name", "slug.slug AS slug"])
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = category.id AND slug.sluggable_type = 'Category'"
        )
        .getRawMany();
      return res;
    } catch (error) {
      throw error;
    }
  }

  async getCostCategoryCountries() {
    try {
      const countries = ["India", "Turkey", "Thailand", "United Arab Emirates"];
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.COST_CATEGORY_COUNTRIES}:${countries}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getCostCategoryListingRelatedQuestions(
    category: { category_id: any; category_name: string },
    categorySlug: { slug: any }
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${category?.category_id}:${ASSISTED_KEYS_ENUM.CATEGORY_NAME}:${category?.category_name}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let questions =
          await this.costRepository.getCostCategoryListingRelatedQuestions(
            category,
            categorySlug
          );
        const length = questions.length;
        questions = questions.slice(0, 5);

        let q1: any = [];
        questions.forEach((question) => {
          let q: any = {};
          q.body = question.body;
          q.answers_count = question.answers_count;
          q.slug = question.slug;
          q.meta_text = `${question?.patient_gender} | ${question?.patient_age}`;
          q.top_answer = {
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
          q1.push(q);
        });
        const result = {
          label: `Questions & Answers ${
            category ? 'on "' + category?.category_name + '"' : ""
          } (${length})`,
          questions_count: length,
          hub_page_link: `/questions/${categorySlug || ""}`,
          questions: q1,
        };
        await redisClient.set(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${category?.category_id}:${ASSISTED_KEYS_ENUM.CATEGORY_NAME}:${category?.category_name}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (error: any) {
      throw error;
    }
  }

  async getCostCategoryListingFaqs(categoryData: { category_id: number }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${categoryData?.category_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let faq = await getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question AS question", "faq.answer AS answer"])

          .innerJoin(
            CategoryFaq,
            "catfaq",
            "catfaq.category_id = :categoryId",
            {
              categoryId: categoryData?.category_id,
            }
          )
          .where("faq.id = catfaq.faq_id")
          .orderBy("faq.created_at", "ASC")
          .andWhere("faq.status_id = 1")
          .limit(10)
          .getRawMany();

        const result = { label: "Frequently Asked Questions", faqs: faq };
        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${categoryData?.category_id}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  getCostCategoryListingTitle(
    customPage: Page,
    categoryData: { category_name: string },
    countryData: { country_name: string }
  ) {
    if (customPage?.title) return customPage?.title;
    return (
      categoryData?.category_name +
      " treatment cost in " +
      countryData?.country_name
    );
  }

  getCostCategoryListingDescription(customPage: Page) {
    if (customPage?.description) return customPage?.description;
    return "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?";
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

      const countryObj = await this.countryRepository.getCountryById(
        slugs?.sluggable_id
      );
      const categories = await this.costRepository.getCostCountryListingPage(
        slugs
      );

      return {
        cost_pages: categories,
        listing_type: pageType,
        title: this.getCostListingTitle(
          customPage,
          countryObj?.name,
          countryObj
        ),
        description: this.getListingDescription(customPage),
        page_heading: "Cost Page",
        canonical_url: await getCanonicalUrl(customPage, xPublicUrl),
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
    if (customPage?.description) return customPage?.description;
    return "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?";
  }

  getCostListingTitle(
    customPage: Page,
    country: string,
    countryObj: { name: string }
  ) {
    if (customPage?.title) return customPage?.title;
    if (country) {
      return "Medical treatment & surgery cost in " + countryObj?.name;
    }
    return "Medical treatment & surgery cost around the world";
  }

  async countryCostPage(
    customPage: Page,
    xPublicUrl: string,
    serviceSlug: string,
    _country: string
  ) {
    try {
      const serviceObj = await this.serviceRepository.getServiceBySlug(
        serviceSlug
      );

      const countrySlugObj: any = await this.slugRepo.getSlugBySlug(_country);
      const country = countrySlugObj?.slug;
      const countryData = await this.countryRepository.getCountryBySlug(
        country
      );
      const categoryFromMetaData = customPage?.meta_data?.category;

      const categoryData = await this.categoryRepository.getCategoryById(
        categoryFromMetaData?.id
      );

      const cost = await this.costRepository.getCountryCostPage(
        serviceSlug,
        country
      );

      let result = {
        title: await this.getTitle(
          { id: null, city_name: null },
          countryData,
          serviceObj,
          customPage
        ),
        description: await this.getDescription(
          customPage,
          { id: null, city_name: null },
          countryData,
          serviceObj
        ),
        category_id: categoryData?.category_id
          ? categoryData?.category_id
          : null,
        url: customPage?.url,
        keywords: !customPage?.meta_data["keywords"]
          ? `${serviceObj.service_name}, Treatment, Cost`
          : customPage?.meta_data["keywords"].join(),
        canonical_url: await getCanonicalUrl(customPage, xPublicUrl),
        page_heading: await this.getPageHeading(
          customPage,
          { id: null, city_name: null },
          countryData,
          serviceObj
        ),
        lead_form_source: {
          source: xPublicUrl,
          service: {
            id: serviceObj.service_id,
            name: serviceObj.service_name,
          },
          specialization: null,
        },
        related_services_cost: await this.getRelatedServicesCost(serviceObj),
        entities: {
          service: serviceObj?.service_name ? serviceObj.service_name : null,
          city: null,
          country: countryData?.country_name ? countryData.country_name : null,
        },
        service_info_page_link: {
          label: `More info on ${serviceObj.service_name}`,
          link: `/info/${serviceSlug}`,
        },
        doctor_listing_page_link: await this.getDoctorListingPageLink(
          serviceSlug,
          null,
          country,
          { city_name: null },
          countryData,
          serviceObj
        ),
        hospital_listing_page_link: await this.getHospitalListingPageLink(
          null,
          country,
          categoryData,
          { city_name: null },
          countryData
        ),
        question_listing_page_link: await this.getQuestionListingPageLink(
          categoryData
        ),
        breadcrumbs: await this.getBreadcrumbs(
          serviceObj,
          categoryData,
          customPage,
          country
        ),
        meta_data: await serviceObj?.service_meta_data,
        top_cities_cost: await this.getTopCitiesCost(
          serviceSlug,
          countryData,
          countrySlugObj
        ),
        keypoints: await serviceObj?.service_meta_data?.keypoints,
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
        doctors_section: await this.getDoctorsSection(
          serviceSlug,
          null,
          country,
          serviceObj,
          countryData,
          { city_id: null, city_name: null },
          customPage
        ),
        side_links: this.sideLinks(customPage),
        facility_section: await this.getFacilitySection(
          null,
          categoryData,
          countryData,
          { city_name: null },
          country,
          customPage
        ),
        related_faqs: await this.getRelatedFaqs(customPage?.meta_data),
        faqs: await this.getFaqs(customPage),
        related_questions: await this.getRelatedQuestions(categoryData),
        related_blogs: await this.getRelatedBlogs(categoryData),
        service_based_links: await this.getServiceRelatedLinks(
          serviceObj?.service_id,
          countryData
        ),
        related_service_based_links: await this.getRelatedServiceBasedLinks(
          categoryData,
          countryData,
          "country"
        ),
        related_specialization_based_links:
          await this.getRelatedSpecializationBasedLinks(
            categoryData,
            countryData
          ),
        specialization_based_links:
          await this.facilityService.getSpecializationBasedLinks(
            countryData?.country_id,
            "country"
          ),
        category_based_links: await this.getCategoryBasedLinks(
          countryData?.country_id,
          "country",
          categoryData
        ),
      };

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getCategoryBasedLinks(
    city_state_country: number,
    pageType: string,
    categoryObj: {
      category_id: number;
      category_name: string;
      categorySlug: { slug: string };
    }
  ) {
    try {
      let result: LooseObject = {
        label: "Other Searched Category Hospitals",
        links: {},
      };
      if (pageType.indexOf("city") > -1 || pageType.indexOf("area") > -1) {
        const cityObj: {
          country_id: number;
          city_name: string;
          slug_slug: string;
        } = await this.locationRepo.getCityObjFromCityId(city_state_country);

        const costPages = await this.costRepository.getCountryCategoryIds(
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
          category_name: string;
          slug: string;
        }[] = await this.facilityRepo.getCategoryBasedLinksForProfile(
          city_state_country,
          specIds,
          categoryIds
        );

        categoriesArr.forEach((category) => {
          result.links[
            `${category?.category_name} Hospitals in ${cityObj?.city_name}`
          ] = `/hospitals/${category.slug}/${cityObj?.slug_slug}`;
        });
      } else if (pageType.indexOf("country") > -1) {
        const countryObj: Slug & Country =
          await this.countryRepository.getCountryById(city_state_country);

        const costPages: Page[] =
          await this.costRepository.getCountryCategoryIds(countryObj?.id);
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

          if (categoryObj?.category_name) {
            categories = categories.filter((item) => {
              return item !== categoryObj.category_id;
            });
          }

          categories = categories?.slice(0, 10);
          categories.forEach((category) => {
            result.links[
              `${category?.name} Hospitals in ${countryObj?.name}`
            ] = `/hospitals/${category.slug}/${countryObj?.slug}`;
          });
        }
      } else if (pageType.indexOf("state") > -1) {
        const countryObj: Slug & Country =
          await this.locationRepo.getCountryObjFromStateId(city_state_country);

        const costPages = await this.costRepository.getCountryCategoryIds(
          countryObj?.sluggable_id
        );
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
          if (categoryObj?.category_name) {
            categories = categories.filter((item) => {
              return item !== categoryObj.category_id;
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
    } catch (error) {
      throw error;
    }
  }

  async getRelatedSpecializationBasedLinks(categoryData, cityOrCountryData) {
    try {
      let result: LooseObject = {
        label: "Other Searched Services",
        links: {},
      };
      const countryObj: Slug & Country =
        await this.countryRepository.getCountryById(
          cityOrCountryData?.country_id
        );

      const specializationIds: number[] =
        await this.categoryRepository.getCategorySpecializationIds(
          categoryData?.category_id
        );
      const specializations =
        await this.doctorRepo.getSpecializationBasedLinksOfCountry(
          cityOrCountryData?.country_id,
          specializationIds
        );
      specializations.forEach((specialization) => {
        result.links[
          `${specialization?.specialization_name} in ${countryObj?.name}`
        ] = `/${specialization.slug}/${countryObj?.slug}`;
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedServiceBasedLinks(
    categoryData,
    cityOrCountryData,
    type: string
  ) {
    try {
      let result: LooseObject = {
        label: "Other Searched Services",
        links: {},
      };
      if (type.indexOf("country") > -1) {
        const countryObj: Slug & Country =
          await this.countryRepository.getCountryById(
            cityOrCountryData?.country_id
          );

        const serviceIds: number[] =
          await this.categoryRepository.getCategoryServiceIds(
            categoryData?.category_id
          );
        const services = await this.doctorRepo.getServicesBasedLinksOfCountry(
          cityOrCountryData?.country_id,
          serviceIds
        );
        services.forEach((service) => {
          result.links[
            `${service?.service_name} in ${countryObj?.name}`
          ] = `/${service.slug}/${countryObj?.slug}`;
        });
      } else {
        const cityObj: {
          country_id: number;
          city_name: string;
          slug_slug: string;
        } = await this.locationRepo.getCityObjFromCityId(
          cityOrCountryData?.city_id
        );

        const serviceIds: number[] =
          await this.categoryRepository.getCategoryServiceIds(
            categoryData?.category_id
          );
        const services = await this.doctorRepo.getServicesBasedLinksOfCity(
          cityOrCountryData?.city_id,
          serviceIds
        );

        services.forEach((service) => {
          result.links[
            `${service?.service_name} in ${cityObj?.city_name}`
          ] = `/${service.slug}/${cityObj?.slug_slug}`;
        });
      }
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getServiceRelatedLinks(serviceId: number, cityOrCountryObj) {
    try {
      let result: LooseObject = {
        label: "Service in other top cities",
        links: {},
      };
      const serviceObj = await this.serviceRepository.getServiceById(serviceId);
      const serviceCities = await getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select(["city.name", "city.id", "slug.slug AS city_slug"])
        .innerJoin(City, "city", "city.id = cost.location_id")
        .innerJoin(
          State,
          "state",
          "state.country_id = :countryId AND city.state_id = state.id",
          { countryId: cityOrCountryObj?.country_id }
        )
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_type = 'City' AND slug.sluggable_id = city.id"
        )
        .where(
          "cost.costable_id = :serviceId AND cost.costable_type = 'Service' AND cost.location_type = 'City'",
          { serviceId }
        )
        .getRawMany();

      serviceCities.forEach((city) => {
        result.links[
          `${serviceObj?.name} in ${city?.city_name}`
        ] = `/${serviceObj.service_slug}/${city?.city_slug}`;
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  async getRelatedFaqs(faqs: any) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FACILITY_RELATED_FAQS}:${faqs}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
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

              return {
                label: "Related Frequently Asked Questions",
                data: Object.keys(mappedFaqs).length > 0 ? mappedFaqs : [],
              };
            }
          }
        }
        const result = {
          label: "Related Frequently Asked Questions",
          data: [],
        };
        await redisClient.set(
          `${REDIS_KEYS.FACILITY_RELATED_FAQS}:${faqs}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  async getRelatedServicesCost(serviceObj: any) {
    try {
      const metaData = serviceObj?.meta_data;
      const relatedServices = metaData ? metaData?.related_services : [];

      const relatedServiceIds = relatedServices.map(
        (service: any) => service.id
      );
      if (relatedServiceIds.length === 0) {
        return [];
      }
      return [];
    } catch (error) {
      throw error;
    }
  }

  sideLinks(customPage: Page) {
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
    customPage: Page,
    xPublicUrl: string,
    serviceSlug: string,
    country: string,
    city: string
  ) {
    try {
      serviceSlug = serviceSlug;
      const citySlug = city;
      const countrySlug = country;
      const serviceObj = await this.serviceRepository.getServiceBySlug(
        serviceSlug
      );
      const countrySlugObj: any = await this.slugRepo.getSlugBySlug(country);
      const cityData = await this.cityRepository.getCityBySlug(city);
      const countryData = await this.countryRepository.getCountryBySlug(
        country
      );
      const categoryFromMetaData = customPage?.meta_data?.category;

      const categoryData = await this.categoryRepository.getCategoryById(
        categoryFromMetaData?.id
      );

      const cost = await this.costRepository.cityCostPage(
        serviceSlug,
        country,
        city
      );

      let result = {
        title: await this.getTitle(
          cityData,
          countryData,
          serviceObj,
          customPage
        ),
        description: await this.getDescription(
          customPage,
          cityData,
          countryData,
          serviceObj
        ),
        url: customPage?.url,
        category_id: categoryData?.category_id
          ? categoryData?.category_id
          : null,
        keywords: !customPage?.meta_data["keywords"]
          ? "Treatment, Cost"
          : customPage?.meta_data["keywords"].join(),
        canonical_url: await getCanonicalUrl(customPage, xPublicUrl),
        page_heading: await this.getPageHeading(
          customPage,
          cityData,
          countryData,
          serviceObj
        ),
        lead_form_source: {
          source: xPublicUrl,
          service: {
            id: serviceObj?.service_id,
            name: serviceObj?.service_name,
          },
          specialization: null,
        },
        meta_data: await serviceObj?.service_meta_data,
        keypoints: await serviceObj?.service_meta_data?.keypoints,
        entities: {
          service: serviceSlug ? serviceSlug : null,
          city: city ? city : null,
          country: country ? country : null,
        },
        service_info_page_link: {
          label: `More info on ${serviceObj.service_name}`,
          link: `/info/${serviceSlug}`,
        },
        related_services_cost: await this.getRelatedServicesCost(serviceObj),
        doctor_listing_page_link: await this.getDoctorListingPageLink(
          serviceSlug,
          citySlug,
          countrySlug,
          cityData,
          countryData,
          serviceObj
        ),
        hospital_listing_page_link: await this.getHospitalListingPageLink(
          citySlug,
          countrySlug,
          categoryData,
          cityData,
          countryData
        ),
        question_listing_page_link: await this.getQuestionListingPageLink(
          categoryData
        ),
        breadcrumbs: await this.getBreadcrumbs(
          serviceObj,
          categoryData,
          customPage,
          country
        ),
        top_cities_cost: await this.getTopCitiesCost(
          serviceSlug,
          countryData,
          countrySlugObj
        ),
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
          serviceSlug,
          citySlug,
          countrySlug,
          serviceObj,
          countryData,
          cityData,
          customPage
        ),
        facility_section: await this.getFacilitySection(
          citySlug,
          categoryData,
          countryData,
          cityData,
          countrySlug,
          customPage
        ),
        faqs: await this.getFaqs(customPage),
        related_faqs: await this.getRelatedFaqs(customPage?.meta_data),
        related_questions: await this.getRelatedQuestions(categoryData),
        related_blogs: await this.getRelatedBlogs(categoryData),
        service_based_links: await this.getServiceRelatedLinks(
          serviceObj?.service_id,
          countryData
        ),
        related_service_based_links: await this.getRelatedServiceBasedLinks(
          categoryData,
          cityData,
          "city"
        ),
        specialization_based_links:
          await this.facilityService.getSpecializationBasedLinks(
            cityData?.city_id,
            "city"
          ),
        category_based_links: await this.getCategoryBasedLinks(
          cityData?.city_id,
          "city",
          categoryData
        ),
      };

      return result;
    } catch (error) {
      throw error;
    }
  }

  //facilities section
  async getFacilitySection(
    citySlug: string | null,
    categoryData: {
      category_name: string;
      category_slug: string;
      category_id: number;
    },
    countryData: { country_name: string },
    cityData: { city_name: string | null },
    countrySlug: string,
    customPage: Page
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FACILITY_SECTION}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}:${categoryData?.category_id}:${ASSISTED_KEYS_ENUM.COUNTRY_SLUG}:${countryData?.country_name}:${ASSISTED_KEYS_ENUM.CITY_SLUG}:${cityData?.city_name}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let title = "";
        let viewMoreLink = "";
        let cityLinks: any = {};
        let facilities: any = [];

        if (citySlug) {
          title = `Top ${categoryData?.category_name} Hospitals in ${countryData.country_name}, ${cityData.city_name}`;
          viewMoreLink = `/hospitals/${categoryData?.category_slug}/${citySlug}`;
        } else {
          title = `Top ${categoryData?.category_name} Hospitals in ${countryData.country_name}`;
          viewMoreLink = `/hospitals/${categoryData?.category_slug}/${countrySlug}`;
        }
        const specializationIds =
          await this.categoryRepository.getCategorySpecializationIds(
            categoryData?.category_id
          );

        const cityIds = customPage?.meta_data["facilities_section"]["city_ids"];
        const cities = await getQueryManager()
          .createQueryBuilder(City, "city")
          .select(["city.id, city.name,slug.slug AS city_slug "])
          .leftJoin(
            Slug,
            "slug",
            "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
          )
          .whereInIds(cityIds)
          .limit(5)
          .getRawMany();

        cities.forEach((city) => {
          cityLinks[
            city.name
          ] = `/hospitals/${categoryData?.category_slug}/${city.city_slug}`;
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
            "facility.name",
            "facility.area_id",
            "facility.city_id, slug.slug AS fac_slug",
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
        facilities.forEach((facility: any) => {
          result.push({
            name: `${facility.facility_name}`,
            slug: `${facility.fac_slug}`,
            url: `/hospital/${facility.fac_slug}`,
            location: `${facility.area_name}, ${facility.city_name}`,
            logo: facility?.media
              ? {
                  url: getImageUrl(facility?.media, "facility_profile_desktop"),
                  alt_text: `${facility?.facility_name}'s logo`,
                }
              : {
                  url: null,
                  alt_text: `${facility?.facility_name}'s logo`,
                },
          });
        });
        const section = {
          title: title,
          view_more_link: viewMoreLink,
          city_links: cityLinks,
          facilities: result,
        };
        await redisClient.set(
          `${REDIS_KEYS.FACILITY_SECTION}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}:${categoryData?.category_id}:${ASSISTED_KEYS_ENUM.COUNTRY_SLUG}:${countryData?.country_name}:${ASSISTED_KEYS_ENUM.CITY_SLUG}:${cityData?.city_name}`,
          JSON.stringify(section),
          {
            EX: 60 * 60 * 24 * 30,
          }
        );
        return section;
      }
    } catch (error) {
      throw error;
    }
  }

  //top cities cost
  async getTopCitiesCost(
    serviceSlug: string,
    countryData: { country_id: number },
    countrySlugObj: Slug
  ) {
    try {
      let service = await this.slugrepo.getSlugBySlug(serviceSlug);

      const topcost = await this.costRepository.getTopCitiesCost(
        countryData,
        service
      );
      let result: any = [];

      topcost.forEach((obj) => {
        result.push({
          name: obj.name,
          cost_page_url: obj.page_id
            ? `/cost/${serviceSlug}/${countrySlugObj?.slug}/${obj.citySlug}`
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

  //doctors section
  async getDoctorsSection(
    serviceSlug: string,
    citySlug: string | null,
    countrySlug: string,
    serviceObj: { service_id: number; service_name: string },
    countryData: { country_id: number; country_name: string },
    cityData: { city_id: number | null; city_name: string | null },
    customPage: Page
  ) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.DOCTOR_SECTION}:${ASSISTED_KEYS_ENUM.SERVICE_ID}:${serviceObj?.service_id}:${ASSISTED_KEYS_ENUM.COUNTRY_ID}:${countryData?.country_id}:${ASSISTED_KEYS_ENUM.CITY_ID}:${cityData?.city_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let title = "";
        let viewMoreLink = "";
        let cityLinks: any = {};
        let doctors: any = [];

        if (citySlug) {
          title = `Top ${serviceObj.service_name} Doctors in ${countryData.country_name}, ${cityData.city_name}`;
          viewMoreLink = `/${serviceSlug}/${citySlug}`;
        } else {
          title = `Top ${serviceObj.service_name} Doctors in ${countryData.country_name}`;
          viewMoreLink = `/${serviceSlug}/${countrySlug}`;
        }
        if (customPage?.meta_data?.doctors_section?.city_ids.length > 0) {
          const cities = await this.cityRepository.getCityObjByCityIds(
            customPage?.meta_data?.doctors_section?.city_ids
          );

          cities.forEach((city) => {
            cityLinks[city.name] = `/${serviceSlug}/${city.city_slug}`;
          });
        }

        const customDoctors =
          customPage?.meta_data["doctors_section"]["doctors"]?.map(
            (doctor: any) => doctor.id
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
              (d: { id: any }) => d.id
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
              serviceId: serviceObj?.service_id,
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
          `${REDIS_KEYS.DOCTOR_SECTION}:${ASSISTED_KEYS_ENUM.SERVICE_ID}:${serviceObj?.service_id}:${ASSISTED_KEYS_ENUM.COUNTRY_ID}:${countryData?.country_id}:${ASSISTED_KEYS_ENUM.CITY_ID}:${cityData?.city_id}`,
          JSON.stringify(section),
          {
            EX: 60 * 60 * 24 * 2,
          }
        );
        return section;
      }
    } catch (error) {
      throw error;
    }
  }

  //faqs
  async getFaqs(customPage: Page) {
    try {
      const service_id = customPage?.meta_data?.path_params?.service_id;
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS_ENUM.SPECIALIZATION_OR_SERVICE}:Service#${service_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const label = "Frequently Asked Questions";

        const data = await getQueryManager()
          .createQueryBuilder(Faq, "faq")
          .select(["faq.question, faq.answer"])
          .where("faq.status_id = 1")
          .innerJoin(
            Tag,
            "tags",
            "tags.owner_id = :service_id AND tags.owner_type = 'Service'",
            { service_id }
          )
          .innerJoin(
            Taggable,
            "taggable",
            "taggable.tag_id = tags.id AND taggable.taggable_type = 'Faq'"
          )
          .where("faq.id = taggable.taggable_id")
          .limit(8)
          .getRawMany();
        const result = { label, data };
        await redisClient.set(
          `${REDIS_KEYS.FAQS}:${ASSISTED_KEYS_ENUM.SPECIALIZATION_OR_SERVICE}:Service#${service_id}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 5,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }

  //breadcrumbs
  async getBreadcrumbs(
    serviceObj: { service_name: string },
    categoryData: { category_name: string; category_slug: string },
    customPage: Page,
    country: string
  ) {
    try {
      const treatmentText = serviceObj?.service_name.includes("Treatment")
        ? ""
        : " Treatment";
      return {
        Home: "/",
        Cost: `/cost/${country}`,
        [`${categoryData?.category_name}`]: `/cost-list/${categoryData?.category_slug}/${country}`,
        [`${serviceObj?.service_name}${treatmentText}`]: customPage?.url,
      };
    } catch (error) {
      throw error;
    }
  }

  //related questions
  async getRelatedQuestions(categoryData: {
    category_id: number;
    category_slug: string;
    category_name: string;
  }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${categoryData?.category_id}:${ASSISTED_KEYS_ENUM.CATEGORY_NAME}:${categoryData?.category_name}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        let category_id = categoryData?.category_id;

        let related_questions: any = {
          label: "",
          questions_count: "",
          hub_page_link: "",
          questions: [],
        };

        related_questions.hub_page_link = `/questions/${categoryData?.category_slug}`;

        let questions = await getQueryManager()
          .createQueryBuilder(Question, "question")
          .select([
            "question.id AS id",
            "question.title AS title",
            "question.body AS question_body",
            "question_slug.slug AS question_slug",
            "question.patient_age AS patient_age",
            "question.patient_gender AS patient_gender",
            "question.author_id",
            "question.author_type",
            "question.created_at",
            "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body,'updated_at',answer.updated_at, 'author_type',answer.author_type,'first_name',doctor.first_name,'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name, 'display_pcture', media.name))as top_answer",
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
            "qcategory.category_id =:category_id",
            { category_id }
          )
          .innerJoin("qcategory.category", "category")

          .orderBy("question.created_at", "DESC")
          .where("question.status_id = 1 and answer.status_id = 1")
          .execute();

        related_questions.questions_count = questions.length;
        questions = questions.slice(0, 5);
        related_questions.label = `Question and Answers on ${categoryData?.category_name} (${related_questions.questions_count})`;
        const length =
          related_questions.questions_count < 5
            ? related_questions.questions_count
            : 5;
        for (let i = 0; i < length; i++) {
          related_questions.questions.push({
            body: questions[i].question_body,
            slug: questions[i].question_slug,
            meta_text: `${questions[i].patient_gender} | ${questions[i].patient_age}`,
            updated_at: this.getLastEditAttribute(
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
        await redisClient.set(
          `${REDIS_KEYS.RELATED_QUESTIONS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${categoryData?.category_id}:${ASSISTED_KEYS_ENUM.CATEGORY_NAME}:${categoryData?.category_name}`,
          JSON.stringify(related_questions),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return related_questions;
      }
    } catch (err: any) {
      throw err;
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

  async getTitle(
    cityData: {
      id: number | null;
      city_name: string | null;
    },
    countryData: {
      country_name: string;
    },
    serviceObj: {
      service_name: string;
    },
    customPage: Page
  ) {
    try {
      let current_year = new Date().getFullYear();
      if (customPage?.title) {
        return `${customPage?.title} | Clinicspots ${current_year}`;
      }
      if (cityData?.id) {
        return `${serviceObj.service_name} Treatment Cost in ${cityData.city_name}, ${countryData.country_name} | Clinicspots ${current_year}`;
      }
      return `${serviceObj.service_name} Treatment Cost in ${countryData.country_name} | Clinicspots ${current_year}`;
    } catch (error) {
      throw error;
    }
  }

  async getDescription(
    customPage: Page,
    cityData: {
      id: number | null;
      city_name: string | null;
    },
    countryData: {
      country_name: string;
    },
    serviceObj: {
      service_name: string;
    }
  ) {
    try {
      if (customPage?.description) {
        return customPage?.description;
      }
      if (cityData?.id) {
        return `Know the Cost for the Best ${serviceObj.service_name} Treatment in ${cityData.city_name}, ${countryData.country_name} | at Clinicspots`;
      }
      return `Know the Cost for the Best ${serviceObj.service_name} Treatment in ${countryData.country_name} at Clinicspots.`;
    } catch (error) {
      throw error;
    }
  }

  async getPageHeading(
    customPage: Page,
    cityData: {
      id: number | null;
      city_name: string | null;
    },
    countryData: {
      country_name: string;
    },
    serviceObj: {
      service_name: string;
    }
  ) {
    if (customPage?.meta_data?.page_heading) {
      return customPage?.meta_data.page_heading;
    }

    if (cityData?.id) {
      return `Cost of ${serviceObj?.service_name} Treatment in ${cityData?.city_name}, ${countryData?.country_name}`;
    }
    return `Cost of ${serviceObj?.service_name} Treatment in ${countryData?.country_name}`;
  }

  async getHospitalListingPageLink(
    citySlug: string | null,
    countrySlug: string,
    categoryData: {
      category_name: string;
      category_slug: string;
    },
    cityData: {
      city_name: string | null;
    },
    countryData: {
      country_name: string;
    }
  ) {
    try {
      if (cityData?.city_name) {
        return {
          label: `${categoryData?.category_name} Hospitals in ${cityData?.city_name}`,
          url: `/hospitals/${categoryData?.category_slug}/${citySlug}`,
        };
      } else {
        return {
          label: `${categoryData?.category_name} Hospitals in ${countryData?.country_name}`,
          url: `/hospitals/${categoryData?.category_slug}/${countrySlug}`,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async getDoctorListingPageLink(
    serviceSlug: string,
    citySlug: string | null,
    countrySlug: string,
    cityData: {
      city_name: string | null;
    },
    countryData: {
      country_name: string;
    },
    serviceObj: {
      service_name: string;
    }
  ) {
    try {
      if (cityData?.city_name) {
        return {
          label: `${serviceObj.service_name} Doctors in ${cityData.city_name}`,
          url: `/${serviceSlug}/${citySlug}`,
        };
      } else {
        return {
          label: `${serviceObj.service_name} Doctors in ${countryData.country_name}`,
          url: `/${serviceSlug}/${countrySlug}`,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async getQuestionListingPageLink(categoryData: {
    category_name: string;
    category_slug: string;
  }) {
    try {
      return {
        label: `${categoryData?.category_name} questions asked by people`,
        link: `/questions/${categoryData?.category_slug}`,
      };
    } catch (error) {
      throw error;
    }
  }

  //related blogs
  async getRelatedBlogs(categoryData: { category_id: number }) {
    try {
      const cacheResults = await redisClient.get(
        `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${categoryData?.category_id}`
      );
      if (cacheResults) {
        return JSON.parse(cacheResults);
      } else {
        const blogPages = await getQueryManager()
          .createQueryBuilder(Blog, "blog")
          .select([
            "blog.id, blog.title, blog.description, slug.slug AS blog_slug,media.name",
          ])
          .leftJoin(Slug, "slug", "slug.sluggable_id = blog.id")
          .where("slug.sluggable_type = 'Blog'")
          .innerJoin(
            Categorizable,
            "categorizable",
            "categorizable.category_id = :category_id AND categorizable.categorizable_type = 'Blog'",
            { category_id: categoryData?.category_id }
          )
          .innerJoin(Page, "page", "page.id = blog.page_id")
          .leftJoin(
            Media,
            "media",
            "media.entity_id = blog.id AND media.entity_type = 'Blog' AND media.purpose = 'blog_banner'"
          )
          .andWhere("page.is_active = true")

          .andWhere(
            "blog.id= categorizable.categorizable_id AND blog.status_id = 1"
          )
          .groupBy("blog.id")
          .limit(5)
          .getRawMany();

        let result: any = [];
        blogPages.forEach((blog: any) => {
          result.push({
            id: blog.id,
            label: blog.title,
            description: blog.description,
            url: `/blog/${blog?.blog_slug}`,
            banner: {
              url: blog?.name ? getImageUrl(blog.name) : null,
              alt_text: "Blog Banner Image",
            },
            slug: blog.blog_slug,
          });
        });

        await redisClient.set(
          `${REDIS_KEYS.RELATED_BLOGS}:${ASSISTED_KEYS_ENUM.CATEGORY_ID}#${categoryData?.category_id}`,
          JSON.stringify(result),
          {
            EX: 60 * 60 * 24 * 7,
          }
        );
        return result;
      }
    } catch (error) {
      throw error;
    }
  }
}

export default CostService;
