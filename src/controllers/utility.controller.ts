import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class UtilityController {
  protected utilityService = container.cradle.utilityService;
  constructor() {
    this.addClick = this.addClick.bind(this);
    this.gpt = this.gpt.bind(this);
  }

  async addClick(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.addClick(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async gpt(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.gpt(req.body);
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

export default UtilityController;
