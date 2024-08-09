import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class InternalLinkingController {
  protected internalLinkingService = container.cradle.internalLinkingService;
  constructor() {
    this.getDoctorInternalLinkings = this.getDoctorInternalLinkings.bind(this);
  }

  async getDoctorInternalLinkings(req: CustomRequest, res: Response) {
    try {
      const result =
        await this.internalLinkingService.getDoctorInternalLinkings(
          req.params.doctor_slug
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

export default InternalLinkingController;
