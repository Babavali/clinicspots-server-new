import { Request, Response } from "express";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { Page } from "../entity";
import { PageOptionsDto } from "../dtos";
class QuestionAnswerController {
  protected quesAnsService = container.cradle.quesAnsService;
  constructor() {
    this.questionListing = this.questionListing.bind(this);
  }

  async questionListing(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 20,
      });
      const result = await this.quesAnsService.questionListing(pageOptionsDto);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      Logger.error(err);
      return sendExceptionResponse(res, err);
    }
  }
}
export default QuestionAnswerController;
