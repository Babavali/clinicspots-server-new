import _ from "lodash";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { PageOptionsDto } from "../dtos";
import { getImageUrl } from "./image.service";
import {
  Blog,
  Categorizable,
  City,
  Cost,
  Media,
  Page,
  Service,
  Slug,
  Specialization,
  State,
} from "../entity";
import { getCanonicalUrl } from "./canonical.service";
import { getQueryManager } from "../core/dataLayes/manager";
import axios from "axios";
import config from "../config";

export default class QuestionAnswerService {
  protected questionAnswerRepo = container.cradle.quesAnsRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected specRepo = container.cradle.specializationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected docService = container.cradle.doctorService;
  protected employeeRepo = container.cradle.employeeRepo;
  protected docRepo = container.cradle.doctorRepo;

  async questionPage(page: Page, xPublicUrl: string, questionSlug: string) {
    try {
      const slugObj = await this.slugRepo.getSlugBySlug(questionSlug);
      let QuestionObj: any = await this.questionAnswerRepo.questionPage(
        slugObj
      );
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
            categories: await this.getCategoryObj(obj.category),
          };
        })
      );
      const specialization =
        await this.categoryRepo.getSpecializationOfCategory(
          result.category[0].id
        );

      const category_ids = _.map(result?.category, "id");

      const answersArr = await this.getAnswersOfQuestion(result.id);
      return {
        question: data,
        answers_count: result.answers_count,
        answers: answersArr,
        title: result?.title
          ? `${result.title.substring(0, 65)} | ClinicSpots`
          : `${result.body.substring(0, 65)} | ClinicSpots`,
        description: answersArr[0]?.body?.replace(/\n/g, " ").substring(0, 155),
        canonical_url: getCanonicalUrl(page, xPublicUrl),
        lead_form_source: {
          source: result.slug,
          service: null,
          specialization: {
            id: specialization?.id,
            name: specialization?.name,
          },
        },
        breadcrumbs: {
          Home: "/",
          Questions: "/questions",
          [`${result.body.substring(0, 65)}`]: `/question/${result.slug}`,
        },
        related_cost_pages: await this.relatedCostPages(result.category[0]),
        related_questions:
          (await this.relatedQuestions(result.body, result.category)) || [],
        related_facility_listing: await this.getRelatedFacilityListing(
          category_ids,
          result.tag,
          result.category
        ),
        related_doctor_listing: await this.getRelatedDoctorListing(
          category_ids,
          result.tag
        ),
        related_blogs: await this.getRelatedBlogs(category_ids),
      };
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

  async getRelatedBlogs(categoryIds: number[]) {
    try {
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
          "categorizable.category_id IN (:...categoryIds) AND categorizable.categorizable_type = 'Blog'",
          { categoryIds }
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

      return result;
    } catch (error: any) {
      Logger.log(error?.message);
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
          ...(await this.categoryRepo.getCategoryServiceIds(category_ids[i])),
        ];
      }

      //Remove Duplicate service ids
      service_ids = [...new Set(service_ids)];
      let specialization_ids: number[] = [];
      for (let i = 0; i < category_ids.length; i++) {
        specialization_ids = [
          ...specialization_ids,
          ...(await this.categoryRepo.getCategorySpecializationIds(
            category_ids[i]
          )),
        ];
      }

      //Remove Duplicate specialization ids
      specialization_ids = [...new Set(specialization_ids)];

      if (service_ids.length > 0) {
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
        for (let service of serviceCountryPageObj) {
          related_doctor_listing.links[
            `${service.name} Doctors in India`
          ] = `/${service.slug}/india`;
        }
      }

      // if (related_doctor_listing.links.length > 4) {
      //   return related_doctor_listing;
      // }
      if (specialization_ids.length > 0) {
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

        for (let specialization of specializationCountryPageObj) {
          related_doctor_listing.links[
            `${specialization.name} Doctors in India`
          ] = `/${specialization.slug}/india`;
        }
      }

      for (let i = 0; i < tags.length; i++) {
        if (tags[i].tag === "Turkey" && specialization_ids.length > 0) {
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
            .innerJoin(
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
            .leftJoin(State, "state", "state.country_id = 223")
            // .where("city.name=:name and city.id=:id", {
            //   name: tags[i].tag,
            //   id: tags[i].id,
            // })
            .where(
              "specialization.status_id = 1 AND specialization.has_city_page = 1"
            )
            .limit(4)
            .getRawMany();

          doctors = [...doctors, ...specializations];
        }
        if (tags[i].type === "City" && specialization_ids.length > 0) {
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
          if (
            tags[i].type === "Specialization" &&
            specialization_ids.length > 0
          ) {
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
      throw err;
    }
  }

  async getRelatedFacilityListing(
    category_ids: number[],
    tags: { tag_id: number; tag: string; type: string; id: number }[],
    category_obj: { name: string; slug: string; id: number }[]
  ) {
    try {
      let related_facility_listing: any = {
        label: "Relevant Hospitals",
        links: {},
      };
      let facilities: any = [];
      for (let i = 0; i < tags.length; i++) {
        if (tags[i].tag === "Turkey") {
          for (let i = 0; i < category_obj.length; i++) {
            related_facility_listing.links[
              `${category_obj[i].name} Hospitals in Turkey`
            ] = `/hospitals/${category_obj[i].slug}/turkey`;
          }
          return related_facility_listing;
        }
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
              "category_slug.sluggable_id IN (:...category_ids) and category_slug.sluggable_type = 'Category'",
              { category_ids }
            )
            .leftJoin("category_slug.category", "category")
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
        for (let i = 0; i < category_obj.length; i++) {
          related_facility_listing.links[
            `${category_obj[i].name} Hospitals in India`
          ] = `/hospitals/${category_obj[i].slug}/india`;
        }
      }

      return related_facility_listing;
    } catch (err: any) {
      throw err;
    }
  }

  async relatedCostPages(category: { id: number; name: string }) {
    try {
      if (category) {
        let related_cost_pages: {
          label: string;
          links: { [key: string]: string };
        } = {
          label: "Related Treatment Cost",
          links: {},
        };
        const serviceIds = await this.categoryRepo.getCategoryServiceIds(
          category?.id
        );
        const costPages = await getQueryManager()
          .createQueryBuilder(Cost, "cost")
          .select(["cost_page_id", "avg", "page.url", "service.name"])
          .where("cost.costable_id IN (:...serviceIds)", { serviceIds })
          .andWhere("costable_type = 'Service'")
          .andWhere("location_type = 'Country' and location_id = 101")
          .innerJoin(Page, "page", "page.id = cost.cost_page_id")
          .innerJoin(Service, "service", "service.id = cost.costable_id")
          .limit(10)
          .getRawMany();

        if (costPages.length > 2) {
          for (let i = 0; i < costPages.length; i++) {
            related_cost_pages.links[
              `${costPages[i].service_name} - $${costPages[i].avg}`
            ] = costPages[i].page_url;
          }
        }
        return related_cost_pages;
      }
      return { label: "Cost of Treatment", links: [] };
    } catch (error: any) {
      throw error;
    }
  }

  async getAnswersOfQuestion(questionId: number) {
    try {
      const answers = await this.questionAnswerRepo.getAnswersOfQuestion(
        questionId
      );

      const data = await Promise.all(
        answers.map(async (obj) => {
          let author: any = {};
          if (obj.author_type === "Employee") {
            author = await this.employeeRepo.getEmployeeById(obj.author_id);
          } else {
            author = await this.docRepo.getDoctorById(obj.author_id);
          }
          const doctorSpecializations =
            obj.author_type === "Doctor"
              ? await this.docService.getDoctorSpecializations(author.id)
              : null;
          const specializations = doctorSpecializations?.map(
            (specialization) => {
              return specialization.adjective;
            }
          );
          return {
            id: obj.id,
            body: obj.body,
            last_update_text: `Answered on ${this.getLastAnsweredAttribute(
              obj.updated_at
            )}`,
            author: {
              author_type: obj.author_type,
              full_name:
                obj.author_type === "Doctor"
                  ? `${author?.title_name} ${author?.first_name} ${author?.last_name}`
                  : `${author?.first_name} ${author?.last_name}`,
              bio: null,
              slug: author?.slug || null,
              url: author?.slug ? `/doctor/${author?.slug}` : null,
              phone: author?.phone || null,
              experience: this.getDoctorExperience(author?.start_year) || null,
              display_picture: author?.media
                ? {
                    url: getImageUrl(author?.media, "display_picture"),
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
      return data;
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

        result.push({
          id: categoryObj.category_id,
          name: categoryObj.category_name,
          slug: {
            slug: categoryObj.category_slug,
            entity_type: "Category",
          },
          parent_id: categoryObj.category_parent_id,
          facility_listing_type: categoryObj.category_facility_listing_type,
          deleted_at: categoryObj.category_deleted_at,
          trashed: categoryObj.category_deleted_at ? true : false,
          services: [],
          specializations: [],
        });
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
            author = await this.docRepo.getDoctorById(question.author_id);
          }
          const doctorSpecializations =
            question.author_type === "Doctor"
              ? await this.docService.getDoctorSpecializations(author.id)
              : null;
          const specializations = doctorSpecializations?.map(
            (specialization) => {
              return specialization.adjective;
            }
          );

          return {
            id: question.id,
            title: question.title,
            body: question.body,
            slug: question.slug,
            anonymity: question.anonymity === 1 ? true : false,
            meta_text: `${
              question.patient_age && question.patient_gender
                ? `${question.patient_gender} | ${question.patient_age}`
                : null
            }`,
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
                slug: author?.slug || null,
                url: author?.slug ? `/doctor/${author?.slug}` : null,
                phone: author?.phone || null,
                experience:
                  this.getDoctorExperience(author?.start_year) || null,
                display_picture: author?.media
                  ? {
                      url: getImageUrl(author?.media, "display_picture"),
                      alt_text: `${author?.title_name} ${author?.first_name} ${author?.last_name}'s profile picture`,
                    }
                  : {
                      url: null,
                      alt_text: `${author?.first_name} ${author?.last_name}'s profile picture`,
                    },
                specializations: specializations,
              },
              // author: {
              //   author_type: question.answer_author_type,
              //   full_name: `${question?.title_name} ${question?.first_name} ${question?.last_name}`,
              //   display_picture: question?.media_name
              //     ? {
              //         url: getImageUrl(question?.media_name, "display_picture"),
              //         alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
              //       }
              //     : {
              //         url: null,
              //         alt_text: `${question?.title_name} ${question?.first_name} ${question?.last_name}'s profile picture`,
              //       },
              //   slug: question.docSlug,
              //   url: `/doctor/${question.docSlug}`,
              //   experience: `${
              //     currentYear - question.start_year
              //   } years of experience`,
              //   specializations: specializationsArray,
              // },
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
        canonical_url: getCanonicalUrl(page, xPublicUrl),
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
        relevant_links: await this.questionAnswerRepo.getRelevantLinks(),
        lead_form_source: {
          source: "questions_hub_page",
          service: null,
          specialization: null,
        },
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
      const categorySlugObj = await this.slugRepo.getSlugBySlug(categorySlug);
      const categoryObj = await this.categoryRepo.getCategoryBySlug(
        categorySlug
      );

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
              ? await this.docService.getDoctorSpecializations(author.id)
              : null;
          const specializations = doctorSpecializations?.map(
            (specialization) => {
              return specialization.adjective;
            }
          );
          return {
            id: question.id,
            title: question.title,
            body: question.body,
            slug: question.slug,
            anonymity: question.anonymity === 1 ? true : false,
            meta_text: `${
              question.patient_age && question.patient_gender
                ? `${question.patient_gender} | ${question.patient_age}`
                : null
            }`,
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
                slug: author?.slug || null,
                url: author?.slug ? `/doctor/${author?.slug}` : null,
                phone: author?.phone || null,
                experience:
                  this.getDoctorExperience(author?.start_year) || null,
                display_picture: author?.media
                  ? {
                      url: getImageUrl(author?.media, "display_picture"),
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
        await this.categoryRepo.getSpecializationOfCategory(
          categoryObj?.category_id
        );
      const result = {
        questions: questionsData,
        meta: questionAnswers.meta,
        category_ids: [categorySlugObj?.sluggable_id],
        pinned_questions: page?.meta_data?.pinned_questions || null,
        listing_type: pageType,
        title: page?.title
          ? page.title
          : `${categoryObj?.category_name} - Questions & Discussions | ClinicSpots`,
        description: page?.description ? page.description : null,
        robots: this.robots(page, questionAnswers),
        canonical_url: getCanonicalUrl(page, xPublicUrl),
        page_heading:
          page?.meta_data?.page_heading || categoryObj?.category_name,
        bottom_content: page?.meta_data?.bottom_content || null,
        total_questions_text: `${questionAnswers.meta.total} questions answered by doctors & treatment decisions assisted by team clinicspots.`,
        hospital_link: {
          label: _.toUpper(
            `BEST ${categoryObj?.category_name} hospitals IN INDIA`
          ),
          url: `/hospitals/${categorySlugObj?.slug}`,
        },
        breadcrumbs: await this.getBreadcrumbs(
          categoryObj.category_name,
          categoryObj.category_parent_id,
          categorySlug
        ),
        relevant_links: await this.questionAnswerRepo.getRelevantLinks(
          categorySlugObj?.sluggable_id
        ),
        lead_form_source: {
          source: categorySlugObj?.slug,
          service: null,
          specialization: categorySpecialization || null,
        },
      };
      return result;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async getBreadcrumbs(
    categoryName: string,
    categoryParentId: number | null,
    categorySlug: string
  ) {
    try {
      if (categoryParentId) {
        const categoryParent = await this.categoryRepo.getCategoryById(
          categoryParentId
        );
        return {
          Home: "/",
          Questions: "/questions",
          [categoryParent?.category_name]: `/questions/${categoryParent?.slug}`,
        };
      }

      return {
        Home: "/",
        Questions: "/questions",
        [categoryName]: `/questions/${categorySlug}`,
      };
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
      const monthNames = [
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
