import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import {
  Answer,
  Category,
  Doctor,
  Question,
  QuestionCategory,
  Slug,
} from "../entity";
import DbException from "../exceptions/Db.exception";
import Logger from "../loaders/logger";

class QuestionAnswerRepository {
  async questionListing(pageOptionsDto: PageOptionsDto) {
    try {
      const Questions = getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "answer.updated_at AS updated_at",
          "slug.slug AS slug",
          "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', categorySlug.slug)) AS category",
          "doctor.id AS doctor_id",
          "doctor.first_name AS first_name",
          "doctor.last_name AS last_name",
          "question.anonymity AS anonymity",
          "doctor.start_year AS start_year",
          "docSlug.slug AS docSlug",
          "doctor.title_name AS title_name",
          "answer.body AS answer_body",
          "answer.author_type AS answer_author_type",
          "answer.author_id AS answer_author_id",
          "docSlug.slug AS docSlug",
          "media.name AS media_name",
        ])
        .addSelect(
          "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1)",
          "answers_count"
        )
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
        )
        .leftJoin(
          Answer,
          "answer",
          `question.id = answer.question_id 
        AND answer.author_type = 'Doctor'    
      AND answer.status_id = 1`
        )
        .leftJoin(
          QuestionCategory,
          "quesCategory",
          "quesCategory.question_id = question.id"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = quesCategory.category_id"
        )
        .leftJoin(
          Slug,
          "categorySlug",
          "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
        )
        .leftJoin(Doctor, "doctor", "doctor.id = answer.author_id")
        .leftJoin(
          Slug,
          "docSlug",
          "docSlug.sluggable_id = doctor.id AND docSlug.sluggable_type = 'Doctor'"
        )
        .leftJoin(
          "doctor.media",
          "media",
          "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
        )
        .where("question.status_id = 1");

      let resultedQuestions = await Questions.offset(pageOptionsDto?.skip)
        .orderBy("answer.updated_at", "DESC")
        .groupBy("question.id")
        .limit(pageOptionsDto?.perPage)
        .getRawMany();

      const total = await Questions.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });

      return new PageDto(resultedQuestions, pageMetaDto);
    } catch (error: any) {
      Logger.log(error);
      throw new DbException({ message: error?.message });
    }
  }

  async questionCategoryListing(
    categoryObj: Slug | null,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const Questions = getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "answer.updated_at AS updated_at",
          "slug.slug AS slug",
          "JSON_ARRAYAGG(JSON_OBJECT('name', category.name, 'slug', categorySlug.slug)) AS category",
          "doctor.id AS doctor_id",
          "doctor.first_name AS first_name",
          "doctor.last_name AS last_name",
          "question.anonymity AS anonymity",
          "doctor.start_year AS start_year",
          "docSlug.slug AS docSlug",
          "doctor.title_name AS title_name",
          "answer.body AS answer_body",
          "answer.author_type AS answer_author_type",
          "answer.author_id AS answer_author_id",
          "docSlug.slug AS docSlug",
          "media.name AS media_name",
        ])
        .addSelect(
          "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1)",
          "answers_count"
        )
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
        )
        .innerJoin(
          Answer,
          "answer",
          "question.id = answer.question_id AND answer.author_type = 'Doctor' AND answer.status_id = 1"
        )
        .leftJoin(
          QuestionCategory,
          "quesCategory",
          "quesCategory.question_id = question.id"
        )
        .leftJoin(
          Category,
          "category",
          "category.id = quesCategory.category_id"
        )
        .leftJoin(
          Slug,
          "categorySlug",
          "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
        )
        .leftJoin(Doctor, "doctor", "doctor.id = answer.author_id")
        .leftJoin(
          Slug,
          "docSlug",
          "docSlug.sluggable_id = doctor.id AND docSlug.sluggable_type = 'Doctor'"
        )
        .leftJoin(
          "doctor.media",
          "media",
          "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
        )
        .where("question.status_id = 1")
        .andWhere("quesCategory.category_id = :categoryId", {
          categoryId: categoryObj?.sluggable_id,
        });

      let resultedQuestions = await Questions.offset(pageOptionsDto?.skip)
        .orderBy("answer.updated_at", "DESC")
        .groupBy("question.id")
        .limit(pageOptionsDto?.perPage)
        .getRawMany();

      const total = await Questions.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });

      return new PageDto(resultedQuestions, pageMetaDto);
    } catch (error: any) {
      Logger.log(error);
      throw new DbException({ message: error?.message });
    }
  }
}

export default QuestionAnswerRepository;
