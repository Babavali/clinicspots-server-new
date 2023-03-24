import { container } from "../loaders/container";
import {
  Blog,
  Categorizable,
  City,
  Cost,
  Doctor,
  Facility,
  Faq,
  Media,
  Page,
  Question,
  Slug,
  Tag,
  Taggable,
} from "../entity";
import cls from "../plugins/cls";
import config from "../config";
import { getQueryManager } from "../core/dataLayes/manager";
import DbException from "../exceptions/Db.exception";

class CostService {
  protected page: Page;

  protected costRepository = container.cradle.costRepository;
  protected serviceRepository = container.cradle.serviceRepository;
  protected cityRepsitory = container.cradle.cityRepository;
  protected countryRepsitory = container.cradle.countryRepository;
  protected categoryRepository = container.cradle.categoryRepo;
  protected serviceData: any;
  protected cityData: any;
  protected countryData: any;
  protected categoryData: any;
  protected serviceSlug: string;
  protected citySlug: string;
  protected countrySlug: string;
  protected slugrepo = container.cradle.slugRepo;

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
        keywords: !this?.page?.meta_data["keywords"]
          ? "Treatment, Cost"
          : this?.page?.meta_data["keywords"].join(),
        canonical_url: await this.getCanonicalUrl(),
        page_heading: await this.getPageHeading(),
        entities: {
          service: serviceSlug ? serviceSlug : null,
          city: null,
          country: country ? country : null,
        },
        service_info_page_link: await this.getServiceInfoPageLink(serviceSlug),
        doctor_listing_page_link: await this.getDoctorListingPageLink(),
        hospital_listing_page_link: await this.getHospitalListingPageink(),
        question_listing_page_link: await this.getQuestionListingPageLink(),
        breadcrumbs: await this.getBreadcrumbs(country),
        meta_data: await this.serviceData.service_meta_data,
        top_cities_cost: await this.getTopCitiesCost(serviceSlug),
        keypoints: await this.serviceData.service_meta_data.keypoints,
        page_cost: {
          min: `$${cost.min}`,
          max: `$${cost.max}`,
          avg: `$${cost.avg}`,
        },
        top_content: this.page.meta_data?.top_content,
        main_content: this.page.meta_data?.main_content,
        bottom_content: this.page.meta_data?.bottom_content,
        leadTemplates:
          this.page.meta_data?.main_content.match(
            "/%##LEAD_FORM=([1-9][0-9]*)##%/"
          ) || [],
        cost_blocks: this.page.meta_data?.cost_blocks,
        doctors_section: await this.getDoctorsSection(),
        facility_section: await this.getFacilitySection(),
        faqs: await this.getFaqs(),
        related_questions: await this.getRelatedQuestions(),
        related_blogs: await this.getRelatedBlogs(),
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
        keywords: !this?.page?.meta_data["keywords"]
          ? "Treatment, Cost"
          : this?.page?.meta_data["keywords"].join(),
        canonical_url: await this.getCanonicalUrl(),
        page_heading: await this.getPageHeading(),
        entities: {
          service: serviceSlug ? serviceSlug : null,
          city: city ? city : null,
          country: country ? country : null,
        },
        service_info_page_link: await this.getServiceInfoPageLink(serviceSlug),
        doctor_listing_page_link: await this.getDoctorListingPageLink(),
        hospital_listing_page_link: await this.getHospitalListingPageink(),
        question_listing_page_link: await this.getQuestionListingPageLink(),
        breadcrumbs: await this.getBreadcrumbs(country),
        meta_data: await this.serviceData.service_meta_data,
        top_cities_cost: await this.getTopCitiesCost(serviceSlug),
        keypoints: await this.serviceData.service_meta_data.keypoints,
        page_cost: {
          min: `$${cost.min}`,
          max: `$${cost.max}`,
          avg: `$${cost.avg}`,
        },
        top_content: this.page.meta_data?.top_content,
        main_content: this.page.meta_data?.main_content,
        bottom_content: this.page.meta_data?.bottom_content,
        leadTemplates:
          this.page.meta_data?.main_content.match(
            "/%##LEAD_FORM=([1-9][0-9]*)##%/"
          ) || [],
        cost_blocks: this.page.meta_data?.cost_blocks,
        doctors_section: await this.getDoctorsSection(),
        facility_section: await this.getFacilitySection(),
        faqs: await this.getFaqs(),
        related_questions: await this.getRelatedQuestions(),
        related_blogs: await this.getRelatedBlogs(),
      };
      return result;
    } catch (error) {
      throw error;
    }
  }

  //facilities section
  async getFacilitySection() {
    try {
      let title = "";
      let viewMoreLink = "";
      let cityLinks: any = {};
      let facilities: any = [];

      if (this.citySlug) {
        title = `Top ${this.categoryData.category_name} Hospitals in ${this.countryData.country_name}, ${this.cityData.city_name}`;
        viewMoreLink = `/hospitals/${this.categoryData.category_slug}/${this.citySlug}`;
      } else {
        title = `Top ${this.categoryData.category_name} Hospitals in ${this.countryData.country_name}`;
        viewMoreLink = `/hospitals/${this.categoryData.category_slug}/${this.countrySlug}`;
      }

      const cityIds = this.page.meta_data["facilities_section"]["city_ids"];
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
        ] = `/hospitals/${this.categoryData.category_slug}/${city.city_slug}`;
      });

      // const customFacilities =
      //   this.page.meta_data["facilities_section"]["facilities"] || [];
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
        ])
        .leftJoin(
          Slug,
          "slug",
          "slug.sluggable_type = 'Facility' AND slug.sluggable_id = facility.id"
        )
        // .leftJoinAndSelect("facility.media", "logo")
        .leftJoinAndSelect("facility.area", "area")
        .leftJoinAndSelect("facility.city", "city")
        .where("facility.status_id = :statusId", { statusId: 1 })
        .limit(3)
        .getRawMany();

      let result: any = [];
      facilities.forEach((facility: any) => {
        result.push({
          name: `${facility.facility_name}`,
          slug: `${facility.fac_slug}`,
          url: `/hospital/${facility.fac_slug}`,
          location: `${facility.area_name}, ${facility.city_name}`,
        });
      });
      const section = {
        title: title,
        view_more_link: viewMoreLink,
        city_links: cityLinks,
        facilities: result,
      };
      return section;
    } catch (error) {
      throw error;
    }
  }

  //top cities cost
  async getTopCitiesCost(serviceSlug: string) {
    let service = await this.slugrepo.getSlugBySlug(serviceSlug);

    try {
      const topcost = await getQueryManager()
        .createQueryBuilder(Cost, "cost")
        .select([
          "city.name AS name",
          "cost.min AS min",
          "cost.max AS max",
          "cost.avg AS avg",
          "slug.slug AS citySlug",
        ])
        .innerJoin(City, "city", "city.id = cost.location_id")
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_type ='City' AND slug.sluggable_id = cost.location_id"
        )
        .where(
          "cost.costable_id = :serviceId AND cost.costable_type = 'Service'",
          {
            serviceId: service?.sluggable_id,
          }
        )
        .andWhere("cost.location_type = 'City'")
        .getRawMany();
      let result: any = [];
      topcost.forEach((obj) => {
        result.push({
          name: obj.name,
          cost_page_url: `/cost/${this.serviceSlug}/india/${obj.citySlug}`,
          cost: {
            min: obj.min,
            max: obj.max,
            avg: obj.avg,
          },
        });
      });

      return result;
    } catch (error) {
      throw error;
    }
  }

  //doctors section
  async getDoctorsSection() {
    try {
      let title = "";
      let viewMoreLink = "";
      let cityLinks: any = {};
      let doctors: any = [];
      // const city = this.citySlug;
      // const country = this.countrySlug;

      if (this.citySlug) {
        title = `Top ${this.serviceData.service_name} Doctors in ${this.countryData.country_name}, ${this.cityData.city_name}`;
        viewMoreLink = `/${this.serviceSlug}/${this.citySlug}`;
      } else {
        title = `Top ${this.serviceData.service_name}  Doctors in ${this.countryData.country_name}`;
        viewMoreLink = `/${this.serviceSlug}/${this.countrySlug}`;
      }
      const cities = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select(["city.id, city.name, slug.slug AS city_slug"])
        .leftJoin(
          Slug,
          "slug",
          "slug.sluggable_id = city.id AND slug.sluggable_type = 'City'"
        )
        .where("city.id IN (:...ids)", {
          ids: this.page.meta_data?.doctors_section?.city_ids,
        })
        .limit(5)
        .getRawMany();

      cities.forEach((city) => {
        cityLinks[city.name] = `/${this.serviceSlug}/${city.city_slug}`;
      });

      // const customDoctors =
      //   this.page.meta_data["doctors_section"]["doctors"]?.map(
      //     (doctor: any) => doctor.id
      //   ) || [];
      // const customDoctorListing = await getQueryManager()
      //   .createQueryBuilder(Page, "page")
      //   .select("page.meta_data")
      //   .where({
      //     url: viewMoreLink,
      //     type: "custom_doctor_listing",
      //     is_active: true,
      //   })
      //   .getRawOne();

      // let custom_doctor_listing_ids = [];
      // if (customDoctorListing) {
      //   custom_doctor_listing_ids =
      //     customDoctorListing.meta_data.ordered_doctors.map(
      //       (d: { id: any }) => d.id
      //     );
      // }

      doctors = await getQueryManager()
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
        ])
        .leftJoin(
          Slug,
          "slug",
          "slug.sluggable_type = 'Doctor' AND slug.sluggable_id = doctor.id"
        )
        .where("doctor.status_id = :statusId", { statusId: 1 })
        .limit(3)
        .getRawMany();

      let result: any = [];
      const date = new Date();
      let currentYear = date.getFullYear();

      doctors.forEach((doctor: any) => {
        result.push({
          full_name: `${
            doctor.titleName + " " + doctor.firstName + " " + doctor.lastName
          }`,
          slug: `${doctor.doc_slug}`,
          url: `/hospital/${doctor.doc_slug}`,
          bio: `${doctor.doctor_bio}`,
          gender: `${doctor.doctor_gender || null}`,
          experience: `${
            currentYear - doctor.doctor_start_year
          } years of experience`,
        });
      });

      const section = {
        title: title,
        view_more_link: viewMoreLink,
        city_links: cityLinks,
        doctors: result,
      };
      return section;
    } catch (error) {
      throw error;
    }
  }

  //faqs
  async getFaqs() {
    try {
      const label = "Frequently Asked Questions";
      const service_id = this.page.meta_data?.path_params?.service_id;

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
      return { label, data };
    } catch (error) {
      throw error;
    }
  }

  //breadcrumbs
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

  //related questions
  async getRelatedQuestions() {
    try {
      let category_id = this.categoryData?.category_id;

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

  //related blogs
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
