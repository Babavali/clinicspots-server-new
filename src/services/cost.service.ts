import { container } from "../loaders/container";
import {
  Blog,
  Categorizable,
  Country,
  Media,
  Page,
  Question,
  Slug,
} from "../entity";
import cls from "../plugins/cls";
import config from "../config";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";

class CostService {
  protected page: Page;
  protected country: any;
  protected costRepository = container.cradle.costRepository;
  protected serviceRepository = container.cradle.serviceRepository;
  protected cityRepsitory = container.cradle.cityRepository;
  protected countryRepsitory = container.cradle.countryRepository;
  protected categoryRepository = container.cradle.categoryRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected serviceData: any;
  protected cityData: any;
  protected countryData: any;
  protected categoryData: any;
  protected serviceSlug: string;
  protected citySlug: string;
  protected countrySlug: string;

  async costCountryListingPage(country: string) {
    try {
      const type = country;
      country = country ? country : "india";
      this.page = await cls.get("page");
      const slugs: any = await this.slugRepo.getSlugBySlug(country);

      this.country = await getQueryManager()
        .createQueryBuilder(Country, "country")
        .select(["country"])
        .where("country.id = :id", { id: slugs?.sluggable_id })
        .getRawOne();

      const listing = await this.costRepository.getCostCountryListingPage(
        slugs
      );

      return {
        cost_pages: listing,
        listing_type: type ? "country" : "all",
        title: this.getCostListingTitle(),
        description: this.getListingDescription(),
        page_heading: "Cost Page",
        canonical_url: await this.getCanonicalUrl(),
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
      console.log("error", error);
    }
  }

  getListingDescription() {
    if (this.page?.description) return this.page?.description;
    return "Whichever treatment you would be looking for, you would be interested in learning the treatment cost, isn't it? At Clinicspots, we provide the treatment cost estimates of all cities! Yes, we are a one-stop destination for knowing the cost estimates of all treatments! So, which treatment cost are you looking for?";
  }

  getCostListingTitle() {
    if (this.page?.title) return this.page?.title;
    if (this?.country) {
      return (
        "Medical treatment & surgery cost in " + this.country?.country_name
      );
    }
    return "Medical treatment & surgery cost around the world";
  }

  async countryCostPage(serviceSlug: string, country: string) {
    try {
      this.serviceSlug = serviceSlug;
      this.countrySlug = country;

      this.page = await cls.get("page");
      this.serviceData = await this.serviceRepository.getServiceBySlug(
        serviceSlug
      );

      let serviceId = this.serviceData.service_id;
      this.countryData = await this.countryRepsitory.getCountryBySlug(country);
      this.categoryData = await this.categoryRepository.getCategoryByServiceId(
        serviceId
      );
      const cost = await this.costRepository.getCountryCostPage(
        serviceSlug,
        country
      );
      let result = {
        title: await this.getTitle(),
        description: await this.getDescription(),
        url: this.page?.url,
        page_heading: await this.getPageHeading(),
        page_cost: {
          min: `$${cost.min}`,
          max: `$${cost.max}`,
          avg: `$${cost.min}`,
        },
        entities: {
          service: serviceSlug ? serviceSlug : null,
          city: null,
          country: country ? country : null,
        },
        service_info_page_link: await this.getServiceInfoPageLink(serviceSlug),
        question_listing_page_link: await this.getQuestionListingPageLink(),
        breadcrumbs: await this.getBreadcrumbs(country),
        meta_data: await this.serviceData.service_meta_data,
        keypoints: await this.serviceData.service_meta_data.keypoints,
        top_content: this.page.meta_data?.top_content,
        main_content: this.page.meta_data?.main_content,
        bottom_content: this.page.meta_data?.bottom_content,
        cost_blocks: this.page.meta_data?.cost_blocks,
        doctor_listing_page_link: await this.getDoctorListingPageLink(),
        hospital_listing_page_link: await this.getHospitalListingPageink(),
        doctors_section: await this.getDoctorsSection(),
      };

      return result;
    } catch (error) {
      throw error;
    }
  }

  async cityCostPage(serviceSlug: string, country: string, city: string) {
    try {
      this.serviceSlug = serviceSlug;
      this.citySlug = city;
      this.countrySlug = country;
      this.page = await cls.get("page");
      this.serviceData = await this.serviceRepository.getServiceBySlug(
        serviceSlug
      );

      let serviceId = this.serviceData.service_id;
      this.cityData = await this.cityRepsitory.getCityBySlug(city);
      this.countryData = await this.countryRepsitory.getCountryBySlug(country);
      this.categoryData = await this.categoryRepository.getCategoryByServiceId(
        serviceId
      );

      const cost = await this.costRepository.cityCostPage(
        serviceSlug,
        country,
        city
      );
      let result = {
        title: await this.getTitle(),
        description: await this.getDescription(),
        url: this.page?.url,
        page_heading: await this.getPageHeading(),
        keywords: !this?.page?.meta_data["keywords"]
          ? "Treatment, Cost"
          : this?.page?.meta_data["keywords"].join(),
        canonical_url: await this.getCanonicalUrl(),
        meta_data: await this.serviceData.service_meta_data,
        keypoints: await this.serviceData.service_meta_data.keypoints,
        entities: {
          service: serviceSlug ? serviceSlug : null,
          city: city ? city : null,
          country: country ? country : null,
        },
        breadcrumbs: await this.getBreadcrumbs(country),
        service_info_page_link: await this.getServiceInfoPageLink(serviceSlug),
        doctor_listing_page_link: await this.getDoctorListingPageLink(),
        hospital_listing_page_link: await this.getHospitalListingPageink(),
        question_listing_page_link: await this.getQuestionListingPageLink(),
        page_cost: {
          min: `$${cost.min}`,
          max: `$${cost.max}`,
          avg: `$${cost.min}`,
        },
        leadTemplates:
          this.page.meta_data?.main_content.match(
            "/%##LEAD_FORM=([1-9][0-9]*)##%/"
          ) || [],
        top_content: this.page.meta_data?.top_content,
        main_content: this.page.meta_data?.main_content,
        bottom_content: this.page.meta_data?.bottom_content,
        cost_blocks: this.page.meta_data?.cost_blocks,
        related_blogs: await this.getRelatedBlogs(),
        related_questions: await this.getRelatedQuestions(),
        doctors_section: await this.getDoctorsSection(),
        faqs: await this.getFaqs(),
      };
      return result;
    } catch (error) {
      throw error;
    }
  }

  async getDoctorsSection() {
    try {
      if (this.citySlug) {
        return {
          title: `Top ${this.serviceData.service_name}  Doctors in ${this.countryData.country_name}, ${this.cityData.city_name}`,
          view_more_link: `/ ${this.serviceSlug}/${this.citySlug}`,
        };
      } else {
        return {
          title: `Top ${this.serviceData.service_name}  Doctors in ${this.countryData.country_name}`,
          view_more_link: `/ ${this.serviceSlug}/${this.countrySlug}`,
        };
      }

      // await getQueryManager()
      //   .createQueryBuilder(City, "city")
      //   .select(["city.id, city.name, slug.slug AS city_slug"])
      //   .leftJoin(Slug, "slug", "slug.sluggable_id = city.id")
      //   .where("city.id IN(:...ids)", {
      //     ids: this.page.meta_data?.doctors_section?.city_ids,
      //   })
      //   .limit(5);
    } catch (error) {
      throw error;
    }
  }
  async getFaqs() {
    try {
      label: "Frequently Asked Questions";
      service_id: this.page.meta_data.path_params.service_id;
      city_id: this.page.meta_data.path_params.city_id;
    } catch (error) {
      throw error;
    }
  }

  async getBreadcrumbs(country: string) {
    try {
      return {
        Home: "/",
        Cost: `/cost/${country}`,
        [`${this.categoryData.category_name}`]: `/cost-list/${this.categoryData.category_slug}/${country}`,
        [`${this.serviceData.service_name} Treatment`]: this.page.url,
      };
    } catch (error) {
      throw error;
    }
  }

  async getRelatedQuestions() {
    try {
      let category = [this.categoryData];
      let category_id = this.categoryData?.category_id;
      console.log(category, category_id);

      let related_questions: any = {
        label: "",
        questions_count: "",
        hub_page_link: "",
        questions: [],
      };

      related_questions.hub_page_link = `/questions/${this.categoryData.category_slug}`;

      const questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id as id",
          "question.title as title",
          "question.body as question_body",
          "question_slug.slug as question_slug",
          "question.patient_age as patient_age",
          "question.patient_gender as patient_gender",
          "question.author_id",
          "question.author_type",
          "question.created_at",
          "JSON_ARRAYAGG(JSON_OBJECT('body',answer.body,'author_type',answer.author_type,'first_name',doctor.first_name,'last_name',doctor.last_name,'slug',slug.slug,'title_name',doctor.title_name, 'display_pcture', media.name))as top_answer",
          "qcategory.category_id",
        ])
        .innerJoin("question.answer", "answer", "answer.author_type = 'Doctor'")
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
        .limit(10)
        .execute();

      related_questions.questions_count = questions.length;
      related_questions.label = `Question and Answers on ${this.categoryData.category_name} (${questions.length})`;

      for (let i = 0; i < 5; i++) {
        related_questions.questions.push({
          body: questions[i].question_body,
          slug: questions[i].question_slug,
          meta_text: `${questions[i].patient_gender} | ${questions[i].patient_age}`,
          top_answer: {
            body: questions[i].top_answer[0].body,
            author: {
              author_type: questions[i].top_answer[0].author_type,
              full_name: `${questions[i].top_answer[0].title_name} ${questions[i].top_answer[0].first_name} ${questions[i].top_answer[0].last_name}`,
              display_picture: questions[0].top_answer[0].display_pcture,
            },

            url: `/doctor/${questions[i].top_answer[0].slug}`,
            slug: questions[i].top_answer[0].slug,
          },
        });
      }

      return related_questions;
    } catch (err: any) {
      throw new DbException({
        message: err?.message,
      });
    }
  }
  async getCanonicalUrl() {
    try {
      const frontendHost = config.app.frontend_host;
      const frontendPath = await cls.get("X-PUBLIC-URL");

      return this.page?.canonical || `${frontendHost}${frontendPath || ""}`;
    } catch (error) {
      throw error;
    }
  }

  async getTitle() {
    try {
      let current_year = new Date().getFullYear();
      if (this.page?.title) {
        return `${this.page?.title} | Clinicspots ${current_year}`;
      }
      if (this.cityData.id) {
        return `${this.serviceData.service_name} Treatment Cost in ${this.cityData.city_name}, ${this.countryData.country_name} | Clinicspots ${current_year}`;
      }
      return `${this.serviceData.service_name} Treatment Cost in ${this.countryData.country_name} | Clinicspots ${current_year}`;
    } catch (error) {
      throw error;
    }
  }

  async getDescription() {
    try {
      if (this.page?.description) {
        return this.page?.description;
      }
      if (this.cityData.id) {
        return `Know the Cost for the Best ${this.serviceData.service_name} Treatment in ${this.cityData.city_name}, ${this.countryData.country_name} | at Clinicspots`;
      }
      return `Know the Cost for the Best ${this.serviceData.service_name} Treatment in ${this.countryData.country_name} at Clinicspots.`;
    } catch (error) {
      throw error;
    }
  }

  async getPageHeading() {
    if (this.page?.meta_data.page_heading) {
      return this.page?.meta_data.page_heading;
    }

    if (this.cityData?.id) {
      return `Cost of ${this.serviceData?.service_name} Treatment in ${this.cityData?.city_name}, ${this.countryData?.country_name}`;
    }
    return `Cost of ${this.serviceData?.service_name} Treatment in ${this.countryData?.country_name}`;
  }

  async getServiceInfoPageLink(serviceSlug: string) {
    return {
      label: `More info on ${this.serviceData.service_name}`,
      link: `/info/${serviceSlug}`,
    };
  }

  async getHospitalListingPageink() {
    try {
      if (this.cityData?.city_name) {
        return {
          label: `${this.categoryData?.category_name} Hospitals in ${this.cityData?.city_name}`,
          url: `/hospitals/${this.categoryData?.category_slug}/${this.citySlug}`,
        };
      } else {
        return {
          label: `${this.serviceData.service_name} Hospitals in ${this.countryData.country_name}`,
          url: `/${this.serviceSlug}/${this.countrySlug}`,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async getDoctorListingPageLink() {
    try {
      if (this.cityData?.city_name) {
        return {
          label: `${this.serviceData.service_name} Doctors in ${this.cityData.city_name}`,
          url: `/${this.serviceSlug}/${this.citySlug}`,
        };
      } else {
        return {
          label: `${this.serviceData.service_name} Doctors in ${this.countryData.country_name}`,
          url: `/${this.serviceSlug}/${this.countrySlug}`,
        };
      }
    } catch (error) {
      throw error;
    }
  }

  async getQuestionListingPageLink() {
    try {
      return {
        label: `${this.categoryData.category_name} questions asked by people`,
        link: `/questions/${this.categoryData.category_slug}`,
      };
    } catch (error) {
      throw error;
    }
  }
  async getRelatedBlogs() {
    const blogPages = await getQueryManager()
      .createQueryBuilder(Blog, "blog")
      .select(["blog.id, blog.title, blog.description, slug.slug AS blog_slug"])
      .leftJoin(Slug, "slug", "slug.sluggable_id = blog.id")
      .where("slug.sluggable_type = 'Blog'")
      .innerJoin(
        Categorizable,
        "categorizable",
        "categorizable.category_id = :category_id AND categorizable.categorizable_type = 'Blog'",
        { category_id: this.categoryData.category_id }
      )
      .innerJoin(Page, "page", "page.id = blog.page_id")
      .andWhere("page.is_active = true")

      .andWhere(
        "blog.id= categorizable.categorizable_id AND blog.status_id = 1"
      )
      .groupBy("blog.id")
      .limit(5)
      .getRawMany();

    return blogPages;
  }
}

export default CostService;
