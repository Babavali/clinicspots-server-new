import { Request, Response } from "express";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";

import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
class SearchController {
  protected searchService = container.cradle.searchService;
  constructor() {
    this.search = this.search.bind(this);
    this.searchServices = this.searchServices.bind(this);
  }

  async search(req: Request, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.search(keyword as string);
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

  async searchServices(req: Request, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.searchServices(keyword as string);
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

export default SearchController;
