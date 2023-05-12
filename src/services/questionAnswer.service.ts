import _ from "lodash";
import Logger from "../loaders/logger";
import { container } from "../loaders/container";
import { PageOptionsDto } from "../dtos";

export default class QuestionAnswerService {
  protected questionAnswerRepo = container.cradle.quesAnsRepository;

  async questionListing(pageOptionsDto: PageOptionsDto) {
    try {
      const questionAnswers = await this.questionAnswerRepo.questionListing(
        pageOptionsDto
      );
      return { success: true, data: questionAnswers };
    } catch (error: any) {
      Logger.log(error?.message);
    }
  }
}
