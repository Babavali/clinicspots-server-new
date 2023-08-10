import { Request, Response } from "express";
import { PageOptionsDto } from "../dtos";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";

import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { Page } from "../entity";
import { NotFound } from "../exceptions";
class BlogController {
  protected blogService = container.cradle.blogService;
  constructor() {
    this.blogPage = this.blogPage.bind(this);
    this.blogListing = this.blogListing.bind(this);
  }

  async blogPage(
    req: Request & { page: Page | undefined; xPublicUrl: string },
    res: Response
  ) {
    try {
      const lang_code: string = req.query?.lang_code as string;

      const result = await this.blogService.blogPage(
        lang_code,
        req.page,
        req.xPublicUrl,
        req.params?.blog_slug
      );
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (!(err instanceof NotFound)) Logger.error(`ERROR: ${err}`);
      return sendExceptionResponse(res, err);
    }
  }

  async blogListing(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 9,
      });

      const result = await this.blogService.blogListing(
        req.xPublicUrl,
        pageOptionsDto
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (!(err instanceof NotFound)) Logger.error(err);
      return sendExceptionResponse(res, err);
    }
  }
}

export default BlogController;
