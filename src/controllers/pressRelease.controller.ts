import { Response } from "express";
import { PageOptionsDto } from "../dtos";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class PressReleaseController {
  protected pressReleaseService = container.cradle.pressReleaseService;
  constructor() {
    this.pressReleaseListing = this.pressReleaseListing.bind(this);
  }

  async pressReleaseListing(req: CustomRequest, res: Response) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 9,
      });

      const result = await this.pressReleaseService.pressReleaseListing(
        pageOptionsDto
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

export default PressReleaseController;
