import { getQueryManager } from "../core/dataLayes/manager";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { Answer, Question } from "../entity";
import DbException from "../exceptions/Db.exception";

class QuestionAnswerRepository {
  async questionListing(pageOptionsDto: PageOptionsDto) {
    try {
      const Questions = getQueryManager()
        .createQueryBuilder(Question, "question")
        .select("question", "answer.body")
        .innerJoin(Answer, "answer", "answer.question_id = question.id")
        .orderBy("answer.updated_at", "DESC");

      const total = await Questions.getCount();
      let resultedQuestions = await Questions.offset(pageOptionsDto?.skip)
        .limit(pageOptionsDto?.perPage)
        .getRawMany();
      const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });

      return new PageDto(resultedQuestions, pageMetaDto);
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default QuestionAnswerRepository;
