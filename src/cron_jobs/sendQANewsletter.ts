import { getQueryManager } from "../core/dataLayes/manager";
import {
  Answer,
  Category,
  Doctor,
  Employee,
  Media,
  Question,
  QuestionCategory,
  Slug,
  Specialization,
  SpecializationOwner,
} from "../entity";
import path from "path";
import moment from "moment";
import { User } from "../entity/user.entity";
import { readHTML } from "../utils/readHtml";
import config from "../config";
import ForgotPasswordEvent from "../events/EmailEvent";
import Handlebars from "handlebars";
import { getImageUrl } from "../services/image.service";

export async function sendQANewsletter() {
  try {
    let limit = 10;
    let offset = 0;
    let hasMoreUsers = true;

    while (hasMoreUsers) {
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
        .offset(offset)
        .limit(limit)
        .getRawMany();

      if (users.length === 0) {
        hasMoreUsers = false;
        console.log("DONE!!!!!!!!!!!!!!!");
        process.exit(0);
      } else {
        await Promise.all(
          users.map(async (user) => {
            const questions = await getQueryManager()
              .createQueryBuilder(Question, "question")
              .select([
                "question.id AS question_id",
                "question.title AS question_title",
                "question.body AS question_body",
                "question.patient_gender AS question_gender",
                "question.patient_age AS question_age",
                "answer.id AS answer_id",
                "answer.body AS answer_body",
                "answer.author_id AS author_id",
                "answer.author_type AS author_type",
                "DATE_FORMAT(answer.created_at, '%D %b,%y') AS answer_date",
                "category.id AS category_id",
                "category.name AS category_name",
                "doctor.id AS doctor_id",
                "CONCAT(doctor.first_name, COALESCE(CONCAT(' ', doctor.middle_name), ''), COALESCE(CONCAT(' ', doctor.last_name), '')) AS doctor_full_name",
                "employee.id AS employee_id",
                "CONCAT(employee.first_name, COALESCE(CONCAT(' ', employee.last_name), '')) AS employee_full_name",
                "media.name AS media",
                "slug.slug AS slug",
                "spec.adjective AS doctor_specialization",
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
                SpecializationOwner,
                "specOwner",
                "specOwner.specialization_owners_id = doctor.id AND specOwner.specialization_owners_type = 'Doctor'"
              )
              .leftJoin(
                Specialization,
                "spec",
                "spec.id = specOwner.specialization_id"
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
              .groupBy("question.id")
              .limit(10)
              .getRawMany();

            await sendEmail(questions, user);
          })
        );

        console.log(`Processed ${users.length} users from offset ${offset}`);
        offset += limit;
      }
    }
  } catch (error) {
    console.log("Error fetching or processing data:", error);
  }
}

function removeHtmlTags(str) {
  return str.replace(/<\/?[^>]+(>|$)/g, "");
}

async function sendEmail(body, user) {
  try {
    const htmlTemplate = readHTML(
      path.join(
        __dirname,
        "..",
        "utils",
        "emails",
        "question_answer_template.html"
      )
    );

    const handlebarsTemplate = Handlebars.compile(htmlTemplate);
    const replacements = {
      USER: "",
      CATEGORY: `${body[0].category_name}`,
      QUESTION_LINK_1: `https://www.clinicspots.com/question/${body[0].slug}`,
      QUESTION_TITLE_1: `${body[0].question_title}`,
      QUESTION_BODY_1: `${body[0].question_body}`,
      QUESTION_GENDER_1: `${body[0].question_gender || "Unknown"}`,
      QUESTION_AGE_1: `${body[0].question_age || "Unknown"}`,
      DOCTOR_IMAGE_1: `${
        body[0].media
          ? getImageUrl(body[0].media)
          : `https://images.clinicspots.com/ClinicSpots/doctorDefaultMale_Dmtcyk9Vah.webp`
      }`,
      DOCTOR_NAME_1: `${body[0].doctor_full_name}`,
      DOCTOR_SPECIALIZATION_1: `${body[0].doctor_specialization}`,
      ANSWER_DATE_1: `${body[0].answer_date}`,
      ANSWER_BODY_1: removeHtmlTags(`${body[0].answer_body}`),

      QUESTION_LINK_2: `https://www.clinicspots.com/question/${body[1].slug}`,
      QUESTION_TITLE_2: `${body[1].question_title}`,
      QUESTION_BODY_2: `${body[1].question_body}`,
      QUESTION_GENDER_2: `${body[1].question_gender || "Unknown"}`,
      QUESTION_AGE_2: `${body[1].question_age || "Unknown"}`,
      DOCTOR_IMAGE_2: `${
        body[1].media
          ? getImageUrl(body[1].media)
          : `https://images.clinicspots.com/ClinicSpots/doctorDefaultMale_Dmtcyk9Vah.webp`
      }`,
      DOCTOR_NAME_2: `${body[1].doctor_full_name}`,
      DOCTOR_SPECIALIZATION_2: `${body[1].doctor_specialization}`,
      ANSWER_DATE_2: `${body[1].answer_date}`,
      ANSWER_BODY_2: removeHtmlTags(`${body[1].answer_body}`),

      QUESTION_LINK_3: `https://www.clinicspots.com/question/${body[2].slug}`,
      QUESTION_TITLE_3: `${body[2].question_title}`,
      QUESTION_BODY_3: `${body[2].question_body}`,
      QUESTION_GENDER_3: `${body[2].question_gender || "Unknown"}`,
      QUESTION_AGE_3: `${body[2].question_age || "Unknown"}`,
      DOCTOR_IMAGE_3: `${
        body[2].media
          ? getImageUrl(body[2].media)
          : `https://images.clinicspots.com/ClinicSpots/doctorDefaultMale_Dmtcyk9Vah.webp`
      }`,
      DOCTOR_NAME_3: `${body[2].doctor_full_name}`,
      DOCTOR_SPECIALIZATION_3: `${body[2].doctor_specialization}`,
      ANSWER_DATE_3: `${body[2].answer_date}`,
      ANSWER_BODY_3: removeHtmlTags(`${body[2].answer_body}`),

      QUESTION_LINK_4: `https://www.clinicspots.com/question/${body[3].slug}`,
      QUESTION_TITLE_4: `${body[3].question_title}`,
      QUESTION_BODY_4: `${body[3].question_body}`,
      QUESTION_GENDER_4: `${body[3].question_gender || "Unknown"}`,
      QUESTION_AGE_4: `${body[3].question_age || "Unknown"}`,
      DOCTOR_IMAGE_4: `${
        body[3].media
          ? getImageUrl(body[3].media)
          : `https://images.clinicspots.com/ClinicSpots/doctorDefaultMale_Dmtcyk9Vah.webp`
      }`,
      DOCTOR_NAME_4: `${body[3].doctor_full_name}`,
      DOCTOR_SPECIALIZATION_4: `${body[3].doctor_specialization}`,
      ANSWER_DATE_4: `${body[3].answer_date}`,
      ANSWER_BODY_4: removeHtmlTags(`${body[3].answer_body}`),

      QUESTION_LINK_5: `https://www.clinicspots.com/question/${body[4].slug}`,
      QUESTION_TITLE_5: `${body[4].question_title}`,
      QUESTION_BODY_5: `${body[4].question_body}`,
      QUESTION_GENDER_5: `${body[4].question_gender || "Unknown"}`,
      QUESTION_AGE_5: `${body[4].question_age || "Unknown"}`,
      DOCTOR_IMAGE_5: `${
        body[4].media
          ? getImageUrl(body[4].media)
          : `https://images.clinicspots.com/ClinicSpots/doctorDefaultMale_Dmtcyk9Vah.webp`
      }`,
      DOCTOR_NAME_5: `${body[4].doctor_full_name}`,
      DOCTOR_SPECIALIZATION_5: `${body[4].doctor_specialization}`,
      ANSWER_DATE_5: `${body[4].answer_date}`,
      ANSWER_BODY_5: removeHtmlTags(`${body[4].answer_body}`),
    };

    const html = handlebarsTemplate(replacements);
    const emailDetails = {
      from: `Clinicspots Support Team <${config.email.username}>`,
      to: user.email,
      subject: "Here is your Monthly Update From ClinicSpots",
      html,
    };
    new ForgotPasswordEvent(emailDetails);
  } catch (err: any) {
    throw err;
  }
}
