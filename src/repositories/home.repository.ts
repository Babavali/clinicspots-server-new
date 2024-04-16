import { getQueryManager } from "../core/dataLayes/manager";
import { Answer, Question, Slug } from "../entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import redis from "../plugins/redis";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { sendRedisResponse } from "../utils/index.util";

class HomeRepository {
  protected utilityService = container.cradle.utilityService;
  async homePage() {
    try {
      const redisKey = `${REDIS_KEYS.HOME_PAGE}`;
      const cacheResults = await redis.get(redisKey);

      if (cacheResults) {
        return sendRedisResponse(cacheResults);
      } else {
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

        questions.forEach((obj) => this.utilityService.parseJSONFields(obj));
        await redis.set(redisKey, JSON.stringify(questions), {
          EX: EXPIRY.TWO_DAYS,
        });
        return questions;
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }
}

export default HomeRepository;
