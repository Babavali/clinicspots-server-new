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
    this.costPage = this.costPage.bind(this);
  }

  async costPage(req: Request, res: Response) {
    try {
        console.log("hello");
        
      const cost = req.params?.cost_slug;
      const result = await this.costService.costPage(cost);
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
