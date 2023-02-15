import { Request, Response } from "express";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
class CostController {
  protected costService = container.cradle.costService;
  constructor() {
    this.cityCostPage = this.cityCostPage.bind(this);
    this.countryCostPage = this.countryCostPage.bind(this);
  }

  async cityCostPage(req: Request, res: Response) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;
      const city = req.params?.city;

      const result = await this.costService.cityCostPage(
        service,
        country,
        city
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

  async countryCostPage(req: Request, res: Response) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;

      const result = await this.costService.countryCostPage(service, country);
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

export default CostController;
