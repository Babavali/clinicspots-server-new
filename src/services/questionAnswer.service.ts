import _ from "lodash";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { PageOptionsDto } from "../dtos";
import { getImageUrl } from "./image.service";
import { Category, Page, Slug } from "../entity";
import { getCanonicalUrl } from "./canonical.service";
import { getQueryManager } from "../core/dataLayes/manager";

export default class QuestionAnswerService {
  protected questionAnswerRepo = container.cradle.quesAnsRepository;
  protected docService = container.cradle.doctorService;
  async questionListing(
    pageType: string,
    page,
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

      // questionAnswers = questionAnswers.data.map((question) => {});

      const result = {
        questions: questionsData,
        meta: questionAnswers.meta,
        category_ids: [],
        pinned_questions: page?.pinned_questions || null,
        listing_type: pageType,
        title: "Ask a Doctor Online FREE Questions on WhatsApp | ClinicSpots",
        description:
          "Talk to the best doctors online in India. Get free opinions for any medical issues. Ask free medical questions on WhatsApp and receive helpful health advice from the top doctors in India.",
        robots: this.robots(page, questionAnswers),
        canonical_url: getCanonicalUrl(page, xPublicUrl),
        page_heading: page?.meta_data?.page_heading || null,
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
        relevant_links: await this.getRelevantLinks(),
        lead_form_source: {
          source: "questions_hub_page",
          service: null,
          specialization: null,
        },
      };
      return result;
    } catch (error: any) {
      Logger.log(error?.message);
    }
  }

  async getRelevantLinks() {
    try {
      const categories = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select(["category.name AS name", "categorySlug.slug AS slug"])
        .innerJoin(
          Slug,
          "categorySlug",
          "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
        )
        .where("category.parent_id IS NULL")
        .getRawMany();

      const links: any = {};

      categories.forEach((category) => {
        links[`${category.name}`] = `/questions/${category.slug}`;
      });
      return links;
    } catch (error: any) {
      Logger.log(error?.message);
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
