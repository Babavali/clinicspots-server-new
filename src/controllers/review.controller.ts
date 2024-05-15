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
  }

  async addReview(req: CustomRequest, res: Response) {
    try {
      const facilitySlug = req.params.facility_slug;
      const result = await this.utilityService.addReview(
        facilitySlug,
        req.body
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
}

export default ReviewController;
