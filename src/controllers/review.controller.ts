import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class ReviewController {
  protected utilityService = container.cradle.utilityService;
  constructor() {
    this.addReview = this.addReview.bind(this);
    this.generateReviewUsingGPT = this.generateReviewUsingGPT.bind(this);
  }

  async addReview(req: CustomRequest, res: Response) {
    try {
      const slug = req.params.slug;
      const result = await this.utilityService.addReview(slug, req.body);

      return sendResponse(
        res,
        { success: true, data: result?.data?.data },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async generateReviewUsingGPT(req: CustomRequest, res: Response) {
    try {
      const slug = req.params.slug;
      const result = await this.utilityService.generateReviewUsingGPT(
        slug,
        req.body.tags
      );

      return sendResponse(
        res,
        { success: true, data: result?.data?.data },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }
}

export default ReviewController;
