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
class BlogController {
  protected blogService = container.cradle.blogService;
  constructor() {
    this.blogPage = this.blogPage.bind(this);
    this.blogListing = this.blogListing.bind(this);
  }

  async blogPage(
    req: Request & { page: Page; x_public_url: string },
    res: Response
  ) {
    try {
      const blog = req.params?.blog_slug;
      const result = await this.blogService.blogPage(
        req.page,
        req.x_public_url,
        blog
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

  async blogListing(
    req: Request & { page: Page; x_public_url: string },
    res: Response
  ) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 9,
      });
      const result = await this.blogService.blogListing(
        req.page,
        req.x_public_url,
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
}

export default BlogController;
