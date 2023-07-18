import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import {
  Answer,
  Category,
  Question,
  QuestionCategory,
  Slug,
  Taggable,
} from "../entity";
import { User } from "../entity/user.entity";
import DbException from "../exceptions/Db.exception";
import Logger from "../loaders/logger";

class QuestionAnswerRepository {
  async submitQuestionWithoutUser(
    body: Question & User & { question_id: number }
  ) {
    try {
      if (body?.question_id) {
        let userId = 0;
        if (body?.phone || body?.email) {
          let user = await getQueryManager().find(User, {
            where: [{ phone: body?.phone }, { email: body?.email }],
          });

          userId = user[0]?.id;
          if (!user || user.length === 0) {
            const newUser = await getQueryManager()
              .createQueryBuilder()
              .insert()
              .into(User)
              .values({
                email: body?.email,
                country_id: body?.country_id,
                phone: body?.phone,
                created_at: new Date(),
                updated_at: new Date(),
              })
              .updateEntity(false)
              .execute();

            userId = newUser?.raw?.insertId;
          }
          const question = await getQueryManager()
            .createQueryBuilder()
            .update(Question)
            .set({
              author_id: userId,
              author_type: "User",
              updated_at: new Date(),
            })
            .where("id = :questionId", { questionId: body?.question_id })
            .execute();
          return question?.raw?.insertId;
        }
      } else {
        const question = await getQueryManager()
          .createQueryBuilder()
          .insert()
          .into(Question)
          .values({
            body: body?.body,
            patient_age: body?.patient_age,
            patient_gender: body?.patient_gender,
            source_url: body?.source_url,
            author_id: 3646,
            author_type: "User",
            anonymity: 1,
            status_id: 3,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .updateEntity(false)
          .execute();
        return question?.raw?.insertId;
      }
    } catch (error: any) {
      Logger.log(error);
      throw new DbException({ message: error?.message });
    }
  }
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
          "question.anonymity AS anonymity",
          "answer.body AS answer_body",
          "answer.author_type AS author_type",
          "answer.author_id AS author_id",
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

  async getAnswersOfQuestion(
    questionId: number,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const answers = getQueryManager()
        .createQueryBuilder(Answer, "answer")
        .select([
          "answer.id AS id",
          "answer.body AS body",
          "answer.author_id AS author_id",
          "answer.author_type AS author_type",
          "answer.updated_at AS updated_at",
        ])
        .where("answer.question_id = :questionId", { questionId })
        .andWhere("answer.status_id = 1");

      let result = await answers
        .orderBy("answer.updated_at", "DESC")
        .offset(pageOptionsDto?.skip)
        .limit(pageOptionsDto?.perPage)
        .getRawMany();

      const total = await answers.getCount();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
      return new PageDto(result, pageMetaDto);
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
