import { getQueryManager } from "../core/dataLayes/manager";
import {
  Answer,
  Blog,
  Categorizable,
  Category,
  Doctor,
  Employee,
  Media,
  Question,
  QuestionCategory,
  Slug,
} from "../entity";
import path from "path";
import moment from "moment";
import { User } from "../entity/user.entity";
import { container } from "../loaders/container";
import { readHTML } from "../utils/readHtml";
import config from "../config";
import ForgotPasswordEvent from "../events/EmailEvent";
import Handlebars from "handlebars";
import { getImageUrl } from "../services/image.service";

export async function sendQANewsletter() {
  try {
    const costRepo = container.cradle.costRepository;
    const categoryRepository = container.cradle.categoryRepo;

    const users = await getQueryManager()
      .createQueryBuilder(User, "user")
      .select(["user.id AS id", "user.email AS email"])
      .where("user.last_email_sent_at >= :startDate", {
        startDate: moment()
          .subtract(15, "day")
          .endOf("day")
          .format("YYYY-MM-DD HH:mm:ss"),
      })
      .orWhere("user.last_email_sent_at IS NULL")
      .andWhere("user.id = 30494")
      .getRawMany();

    users.forEach(async (user) => {
      const questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS question_id",
          "question.body AS body",
          "answer.id AS answer_id",
          "answer.body AS answer_body",
          "answer.author_id AS author_id",
          "answer.author_type AS author_type",
          "category.id AS category_id",
          "category.name AS category_name",
          "doctor.id AS doctor_id",
          "CONCAT(doctor.first_name, COALESCE(CONCAT(' ', doctor.middle_name), ''), COALESCE(CONCAT(' ', doctor.last_name), '')) AS doctor_full_name",
          "employee.id AS employee_id",
          "CONCAT(employee.first_name, COALESCE(CONCAT(' ', employee.last_name), '')) AS employee_full_name",
          "media.name AS media",
          "slug.slug AS slug",
        ])
        .innerJoin(Answer, "answer", "answer.question_id = question.id")
        .innerJoin(
          QuestionCategory,
          "questionCategory",
          "questionCategory.question_id = question.id"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = questionCategory.category_id"
        )
        .leftJoin(
          Doctor,
          "doctor",
          "answer.author_type = 'Doctor' AND doctor.id = answer.author_id"
        )
        .leftJoin(
          Employee,
          "employee",
          "answer.author_type = 'Employee' AND employee.id = answer.author_id"
        )
        .leftJoin(
          Media,
          "media",
          "media.entity_id = doctor.id AND media.entity_type = 'Doctor'"
        )
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_type = 'Question' AND slug.sluggable_id = question.id"
        )
        .orderBy("question.updated_at", "DESC")
        .limit(10)
        .getRawMany();

      await sendEmail(questions, user);
    });

    // sendMail();
  } catch (error) {
    console.log("Error fetching or processing data:", error);
  }
}

async function sendEmail(body, _user) {
  try {
    // const htmlTemplate = readHTML(
    //   path.join(__dirname, "..", "utils", "emails", "newsletter.html")
    // );
    if (body?.relatedBlogs?.length >= 2 && body?.generalBlogs?.length >= 2) {
      // const handlebarsTemplate = Handlebars.compile(htmlTemplate);
      // const replacements = {
      //   USER_NAME: "User",
      //   CATEGORY: body?.relatedBlogs?.[0]?.category,
      //   BLOG_LINK_1: `https://www.clinicspots.com/blog/${body?.relatedBlogs[0]?.slug}`,
      //   BLOG_IMAGE_1: `${
      //     body?.relatedBlogs[0]?.banner
      //       ? getImageUrl(body?.relatedBlogs[0].banner)
      //       : `https://images.clinicspots.com/ClinicSpots/Banner/blog_phRp6YJKzR.webp`
      //   }`,
      //   BLOG_TITLE_1: `${body?.relatedBlogs[0]?.title}`,
      //   BLOG_DESCRIPTION_1: `${body?.relatedBlogs[0]?.description}`,
      //   BLOG_LINK_2: `https://www.clinicspots.com/blog/${body?.relatedBlogs[1]?.slug}`,
      //   BLOG_IMAGE_2: `${
      //     body?.relatedBlogs[1]?.banner
      //       ? getImageUrl(body?.relatedBlogs[1].banner)
      //       : `https://images.clinicspots.com/ClinicSpots/Banner/blog_phRp6YJKzR.webp`
      //   }`,
      //   BLOG_TITLE_2: `${body?.relatedBlogs[1]?.title}`,
      //   BLOG_DESCRIPTION_2: `${body?.relatedBlogs[1]?.description}`,
      //   COST_SERVICE_1: body?.relatedCostPages[0]?.service_name,
      //   COST_LINK_1: `https://www.clinicspots.com${body?.relatedCostPages[0]?.page_url}`,
      //   BLOG_LINK_3: `https://www.clinicspots.com/blog/${body?.relatedBlogs[2]?.slug}`,
      //   BLOG_IMAGE_3: `${
      //     body?.relatedBlogs[2]?.banner
      //       ? getImageUrl(body?.relatedBlogs[2].banner)
      //       : `https://images.clinicspots.com/ClinicSpots/Banner/blog_phRp6YJKzR.webp`
      //   }`,
      //   BLOG_TITLE_3: `${body?.relatedBlogs[2]?.title}`,
      //   BLOG_DESCRIPTION_3: `${body?.relatedBlogs[2]?.description}`,
      //   BLOG_LINK_4: `https://www.clinicspots.com/blog/${body?.generalBlogs[0]?.slug}`,
      //   BLOG_IMAGE_4: `${
      //     body?.generalBlogs[0]?.banner
      //       ? getImageUrl(body?.generalBlogs[0].banner)
      //       : `https://images.clinicspots.com/ClinicSpots/Banner/blog_phRp6YJKzR.webp`
      //   }`,
      //   BLOG_TITLE_4: `${body?.generalBlogs[0]?.title}`,
      //   BLOG_DESCRIPTION_4: `${body?.generalBlogs[0]?.description}`,
      //   COST_SERVICE_2: body?.relatedCostPages[1]?.service_name,
      //   COST_LINK_2: `https://www.clinicspots.com${body?.relatedCostPages[1]?.page_url}`,
      //   UNSUBSCRIBE_LINK: "https://www.clinicspots.com",
      // };
      // const html = handlebarsTemplate(replacements);
      // const emailDetails = {
      //   from: `Clinicspots Support Team <${config.email.username}>`,
      //   to: "mrigank@clinicspots.com",
      //   subject: "Here is your Monthly Update From ClinicSpots",
      //   html,
      // };
      // new ForgotPasswordEvent(emailDetails);
    }
  } catch (err: any) {
    throw err;
  }
}
