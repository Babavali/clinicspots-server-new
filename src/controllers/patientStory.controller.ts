import { Request, Response } from "express";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
class PatientStoryController {
  protected patientStoryService = container.cradle.patientStoryService;
  constructor() {
    this.patientStoryPage = this.patientStoryPage.bind(this);
  }

  async patientStoryPage(req: Request, res: Response) {
    try {
      const patientStory = req.params?.patient_story_slug;
      const result = await this.patientStoryService.patientStoryPage(patientStory);
      console.log("controkker");
      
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
