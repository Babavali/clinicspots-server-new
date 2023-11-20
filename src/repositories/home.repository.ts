import { getQueryManager } from "../core/dataLayes/manager";
import { Answer, Question, Slug } from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";

class HomeRepository {
  async homePage() {
    try {
      const questions = await getQueryManager()
        .createQueryBuilder(Question, "question")
        .select([
          "question.id AS id",
          "question.title AS title",
          "question.body AS body",
          "slug.slug AS slug",
          "(SELECT JSON_OBJECT('body', answer.body, 'author_id', answer.author_id, 'author_type', answer.author_type, 'updated_at', answer.updated_at) FROM answers answer WHERE answer.question_id = question.id AND answer.status_id = 1 ORDER BY answer.created_at DESC LIMIT 1) AS latest_answer",
        ])
        .innerJoin(
          Answer,
          "answer",
          "answer.question_id = question.id AND answer.status_id = 1"
        )
        .innerJoin(
          Slug,
          "slug",
          "slug.sluggable_id = question.id AND slug.sluggable_type = 'Question'"
        )
        .where("question.status_id = 1")
        .andWhere("answer.author_type = 'Doctor'")
        .orderBy("question.created_at", "DESC")
        .groupBy("question.id")
        .limit(5)
        .getRawMany();

      return questions;
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default HomeRepository;
