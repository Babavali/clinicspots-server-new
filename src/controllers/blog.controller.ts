import { Response } from "express";
import { PageOptionsDto } from "../dtos";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";

class BlogController {
  protected blogService = container.cradle.blogService;
  constructor() {
    this.blogPage = this.blogPage.bind(this);
    this.blogListing = this.blogListing.bind(this);
    this.blogRss = this.blogRss.bind(this);
    this.getBlogsByCategory = this.getBlogsByCategory.bind(this);
  }

  async blogPage(req: CustomRequest, res: Response) {
    try {
      if (res.headersSent) return;
      
      const lang_code: string = req.query?.lang_code as string;

      const result = await this.blogService.blogPage(
        lang_code,
        req.page,
        req.xPublicUrl,
        req.params?.blog_slug,
        req.device.type
      );

      if (res.headersSent) return;
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (res.headersSent) return;
      return sendExceptionResponse(req, res, err);
    }
  }

  async blogListing(req: CustomRequest, res: Response) {
    try {
      if (res.headersSent) return;

      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 9,
      });

      const result = await this.blogService.blogListing(
        req.xPublicUrl,
        pageOptionsDto,
        req.device.type
      );

      if (res.headersSent) return;
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (res.headersSent) return;
      return sendExceptionResponse(req, res, err);
    }
  }

  async blogRss(req: CustomRequest, res: Response) {
    try {
      if (res.headersSent) return;

      const result = await this.blogService.blogRss();

      if (res.headersSent) return;
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (res.headersSent) return;
      return sendExceptionResponse(req, res, err);
    }
  }

  async getBlogsByCategory(req: CustomRequest, res: Response) {
    try {
      if (res.headersSent) return;

      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 9,
      });

      const result = await this.blogService.getBlogsByCategory(
        req.params.category_slug,
        pageOptionsDto,
        req.device.type
      );

      if (res.headersSent) return;
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (res.headersSent) return;
      return sendExceptionResponse(req, res, err);
    }
  }
}

export default BlogController;
