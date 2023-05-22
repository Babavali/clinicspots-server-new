import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import {
  Answer,
  Category,
  Doctor,
  Question,
  QuestionCategory,
  Slug,
  Taggable,
} from "../entity";
import DbException from "../exceptions/Db.exception";
import Logger from "../loaders/logger";

class QuestionAnswerRepository {
  async questionListing(
    pageOptionsDto: PageOptionsDto,
    categoryObj?: Slug | null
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
          "JSON_ARRAYAGG(JSON_OBJECT('answer_body', answer.body, 'author_id', answer.author_id, 'author_type', answer.author_type, 'updated_at', answer.updated_at)) AS answers",
        ])
        .addSelect(
          "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.status_id = 1)",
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
          "question.id = answer.question_id AND answer.status_id = 1"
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
        .leftJoin(
          Doctor,
          "doctor",
          "doctor.id = answer.author_id AND answer.author_type = 'Doctor'"
        )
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
        .where("question.status_id = 1 AND answer.status_id = 1");
      if (categoryObj) {
        Questions.andWhere("quesCategory.category_id = :categoryId", {
          categoryId: categoryObj?.sluggable_id,
        });
      }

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

  async getAnswersOfQuestion(questionId: number) {
    try {
      const answers = await getQueryManager()
        .createQueryBuilder(Answer, "answer")
        .select([
          "answer.id AS id",
          "answer.body AS body",
          "answer.author_id AS author_id",
          "answer.author_type AS author_type",
          "answer.updated_at AS updated_at",
        ])
        .where("answer.question_id = :questionId", { questionId })
        .andWhere("answer.status_id = 1")
        .orderBy("answer.updated_at", "DESC")
        .getRawMany();
      return answers;
    } catch (error: any) {
      Logger.log(error);
      throw new DbException({ message: error?.message });
    }
  }

  async questionPage(slugObj: Slug | null) {
    try {
      const question = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "question.anonymity AS anonymity",
          "question.status_id AS status_id",
          "question.created_at AS created_at",
          "question.updated_at AS updated_at",
          "question.source_url AS source_url",
          "question.author_id AS author_id",
          "question.author_type AS author_type",
          "slug.slug AS slug",
          "question.patient_age AS patient_age",
          "question.patient_gender AS patient_gender",
          "JSON_ARRAYAGG(JSON_OBJECT('id', category.id, 'name', category.name, 'slug', categorySlug.slug)) AS category",
          "JSON_ARRAYAGG(JSON_OBJECT('id', answer.id, 'body', answer.body)) AS answers",
          "JSON_ARRAYAGG(JSON_OBJECT( 'tag_id', tag.id, 'tag', tag.tag, 'type', tag.owner_type, 'id', tag.owner_id)) AS tag",
        ])
        .addSelect(
          "(select Count(DISTINCT(answer.id)) from answers answer where question.id = answer.question_id AND answer.status_id = 1)",
          "answers_count"
        )
        .innerJoin(Slug, "slug", "slug.slug = :slug", { slug: slugObj?.slug })
        .leftJoin(Answer, "answer", "answer.question_id = question.id")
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
        .leftJoin(
          Taggable,
          "taggable",
          "taggable.taggable_id = question.id AND taggable.taggable_type='Question'"
        )
        .leftJoin("taggable.tag", "tag")
        .where("question.id = :questionId", {
          questionId: slugObj?.sluggable_id,
        })
        .andWhere("question.status_id = 1 AND answer.status_id = 1")
        .groupBy("question.id")
        .getRawMany();
      return question;
    } catch (error: any) {
      Logger.log(error?.message);
      throw new DbException({ message: error?.message });
    }
  }

  async getRelevantLinks(categoryId?: number) {
    try {
      let categories;
      if (categoryId) {
        categories = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select(["category.name AS name", "categorySlug.slug AS slug"])
          .addSelect(
            "(select Count(DISTINCT(question.id)) from question_category questionCat INNER JOIN questions question ON question.id = questionCat.question_id where questionCat.category_id = category.id AND question.status_id = 1)",
            "questions_count"
          )
          .innerJoin(
            Slug,
            "categorySlug",
            "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
          )
          .where("category.parent_id = :categoryId", { categoryId })
          .getRawMany();
      } else {
        categories = await getQueryManager()
          .createQueryBuilder(Category, "category")
          .select(["category.name AS name", "categorySlug.slug AS slug"])
          .addSelect(
            "(select Count(DISTINCT(question.id)) from question_category question where question.category_id = category.id)",
            "questions_count"
          )
          .innerJoin(
            Slug,
            "categorySlug",
            "categorySlug.sluggable_id = category.id AND categorySlug.sluggable_type = 'Category'"
          )
          .where("category.parent_id IS NULL")
          .getRawMany();
      }
      const links: any = {};

      categories.forEach((category) => {
        if (category.questions_count >= 3)
          links[`${category.name}`] = `/questions/${category.slug}`;
      });
      return links;
    } catch (error: any) {
      Logger.log(error?.message);
      throw error;
    }
  }
}

export default QuestionAnswerRepository;
