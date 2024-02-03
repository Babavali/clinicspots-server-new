import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class HomeController {
  protected homeService = container.cradle.homeService;
  constructor() {
    this.homePage = this.homePage.bind(this);
  }

  async homePage(req: CustomRequest, res: Response) {
    try {
      const result = await this.homeService.homePage(
        req.xPublicUrl,
        req.device.type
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

export default HomeController;
