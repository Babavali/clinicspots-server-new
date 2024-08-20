import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import { QUESTION_LISTING_TYPE } from "../utils/listingType.util";
import { CustomRequest } from "../utils/type";
import { validationRulesQuestionListing } from "../utils/validationRules";
import { ENTITY } from "../utils/enums/entity.enum";
import { VIEWS_TYPE } from "../utils/enums/viewsType.enum";
class QuestionAnswerController {
  protected quesAnsService = container.cradle.quesAnsService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected utilityRepo = container.cradle.utilityRepository;
  constructor() {
    this.questionListing = this.questionListing.bind(this);
    this.questionPage = this.questionPage.bind(this);
    this.submitQuestion = this.submitQuestion.bind(this);
    this.questionViewCount = this.questionViewCount.bind(this);
    this.getQuestionsForDoctor = this.getQuestionsForDoctor.bind(this);
    this.getSavedQuestions = this.getSavedQuestions.bind(this);
  }

  async submitQuestion(req: CustomRequest, res: Response) {
    try {
      const result = await this.quesAnsService.submitQuestion(req.body);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async questionListing(req: CustomRequest, res: Response) {
    try {
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        validationRulesQuestionListing()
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
      return sendExceptionResponse(req, res, err);
    }
  }

  async getQuestionsForDoctor(req: CustomRequest, res: Response) {
    try {
      const result = await this.quesAnsService.getQuestionsForDoctor(req.query);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getSavedQuestions(req: CustomRequest, res: Response) {
    try {
      const result = await this.quesAnsService.getSavedQuestions(req.query);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async questionPage(req: CustomRequest, res: Response) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const questionSlug = req?.params?.question_slug;
      const result = await this.quesAnsService.questionPage(
        req.xPublicUrl,
        questionSlug,
        pageOptionsDto,
        req.query.lang_code as string,
        req.query.is_new,
        req.query.doctorId
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async questionViewCount(req: CustomRequest, res: Response) {
    try {
      const result =
        (
          await this.utilityRepo.getViewCount(
            parseInt(req.params.id as string, 10),
            ENTITY.QA,
            VIEWS_TYPE.VIEW
          )
        ).view_count || 0;

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }
}
export default QuestionAnswerController;
