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
import { QUESTION_LISTING_TYPE } from "../utils/listingType.util";
class QuestionAnswerController {
  protected quesAnsService = container.cradle.quesAnsService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  constructor() {
    this.questionListing = this.questionListing.bind(this);
    this.questionPage = this.questionPage.bind(this);
    this.submitQuestionWithoutUser = this.submitQuestionWithoutUser.bind(this);
  }

  protected validationRules() {
    return {
      all_questions_listing: {
        sluggable_types: [],
        with_sluggable: true,
      },
      category_questions_listing: {
        sluggable_types: ["Category"],
        with_sluggable: true,
      },
    };
  }

  async submitQuestionWithoutUser(req: Request, res: Response) {
    try {
      const result = await this.quesAnsService.submitQuestionWithoutUser(
        req.body
      );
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

  async questionListing(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        this.validationRules()
      );

      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 15,
      });
      let result: any = {};
      if (
        pageType.includes(QUESTION_LISTING_TYPE.ALL_QUESTIONS_LISTING.valueOf())
      ) {
        result = await this.quesAnsService.questionListing(
          pageType,
          req.page,
          req.xPublicUrl,
          pageOptionsDto
        );
      } else {
        const categorySlug = req?.params?.category_slug;
        result = await this.quesAnsService.questionCategoryListing(
          pageType,
          req.page,
          req.xPublicUrl,
          pageOptionsDto,
          categorySlug
        );
      }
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

  async questionPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const lang_code: string = req.query?.lang_code as string;

      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const questionSlug = req?.params?.question_slug;
      const result = await this.quesAnsService.questionPage(
        req.xPublicUrl,
        questionSlug,
        pageOptionsDto,
        lang_code
      );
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
