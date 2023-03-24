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
class PatientStoryController {
  protected patientStoryService = container.cradle.patientStoryService;
  constructor() {
    this.patientStoryPage = this.patientStoryPage.bind(this);
    this.patientStoryListing = this.patientStoryListing.bind(this);
  }

  async patientStoryListing(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      console.log(req.xPublicUrl);

      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 9,
      });
      const result = await this.patientStoryService.patientStoryListing(
        req.page,
        req.xPublicUrl,
        pageOptionsDto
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

  async patientStoryPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const patientStory = req.params?.patient_story_slug;
      const result = await this.patientStoryService.patientStoryPage(
        req.page,
        req.xPublicUrl,
        patientStory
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
export default PatientStoryController;
