import _ from "lodash";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { PageOptionsDto } from "../dtos";
import { getImageUrl } from "./image.service";
import { Cost, Page } from "../entity";
import { getCanonicalUrl } from "./canonical.service";
import { getQueryManager } from "../core/dataLayes/manager";

export default class QuestionAnswerService {
  protected questionAnswerRepo = container.cradle.quesAnsRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected specRepo = container.cradle.specializationRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected docService = container.cradle.doctorService;

  async questionPage(page: Page, xPublicUrl: string, questionSlug: string) {
    try {
      const slugObj = await this.slugRepo.getSlugBySlug(questionSlug);
      let result: any = await this.questionAnswerRepo.questionPage(slugObj);
      const data = await Promise.all(
        result.map(async (obj) => {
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
      console.log(result);
      const specialization =
        await this.categoryRepo.getSpecializationOfCategory(
          result[0].category[0].id
        );
      return {
        question: data,
        answers_count: result[0].answers_count,
        //todo
        answers: await this.getAnswersOfQuestion(result[0].id),
        title: result[0]?.title
          ? `${result[0].substring(0, 65)} | ClinicSpots`
          : `${result[0].body.substring(0, 65)} | ClinicSpots`,
        //todo
        // description:this.getDescription(),
        canonical_url: getCanonicalUrl(page, xPublicUrl),
        lead_form_source: {
          source: result[0].slug,
          service: null,
          specialization: {
            id: specialization?.id,
            name: specialization?.name,
          },
        },
        breadcrumbs: {
          Home: "/",
          Questions: "/questions",
          [`${result[0].body.substring(0, 65)}`]: `/question/${result[0].slug}`,
        },
        related_cost_pages: await this.relatedCostPages(result[0].category[0]),
      };
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }

  async relatedCostPages(category: { id: number; name: string }) {
    try {
      console.log(category);
      let costPage: any;
      if (category) {
        let capitalizedName = "India";
        let result = {
          label: `Cost of Treatment in ${capitalizedName}`,
          links: [],
        };
        const serviceIds = await this.categoryRepo.getCategoryServiceIds(
          category?.id
        );
        costPage = await getQueryManager()
          .createQueryBuilder(Cost, "cost")
          .select("cost_page_id", "avg")
          .where("cost.costable_id IN (:...id)", { id: serviceIds })
          .andWhere('costable_type = "Service"')
          .andWhere('location_type = "Country"')
          .andWhere("location_id = :locid", {
            locid: 101,
          })
          .getRawMany();
        console.log(costPage);

        let page;
        if (costPage) {
          page = getQueryManager()
            .createQueryBuilder(Page, "page")
            .where("page.id=:id", { id: costPage.cost_page_id });
          result.links[`${category.name} - ${costPage.avg}`] = page.url;
        }
        return result;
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
          return {
            id: obj.id,
            body: obj.body,
            last_update_text: this.getLastAnsweredAttribute(obj.updated_at),
            author: {
              author_type: obj.author_type,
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
      console.log(result);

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

          const date = new Date();
          let currentYear = date.getFullYear();

          let specializationsArray: string[] = [];
          const specializations =
            await this.docService.getDoctorSpecializations(question?.doctor_id);
          specializations.forEach((specialization) => {
            specializationsArray.push(specialization.adjective);
          });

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
                experience: `${
                  currentYear - question.start_year
                } years of experience`,
                specializations: specializationsArray,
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

          const date = new Date();
          let currentYear = date.getFullYear();

          let specializationsArray: string[] = [];
          const specializations =
            await this.docService.getDoctorSpecializations(question?.doctor_id);
          specializations.forEach((specialization) => {
            specializationsArray.push(specialization.adjective);
          });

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
                experience: `${
                  currentYear - question.start_year
                } years of experience`,
                specializations: specializationsArray,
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
}
