import { Request, Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import Logger from "../loaders/logger";
import { Page } from "../entity";
import { NotFound } from "../exceptions";
import { FACILITYTYPE } from "../utils/enums/facilityType.enum";
class HospitalController {
  protected facilityService = container.cradle.facilityService;

  constructor() {
    this.profile = this.profile.bind(this);
    // this.addReview = this.addReview.bind(this);
    this.addRating = this.addRating.bind(this);
    this.facilityDoctorsListing = this.facilityDoctorsListing.bind(this);
  }

  async facilityDoctorsListing(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });

      const facilitySlug = req.params.facility_slug;
      const categorySlug = req.params.category;

      const result = await this.facilityService.facilityDoctorsListing(
        FACILITYTYPE.CLINIC,
        req.page,
        req.xPublicUrl,
        facilitySlug,
        categorySlug,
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

  async addRating(req: Request, res: Response) {
    try {
      const facilitySlug = req.params.facility_slug;
      const rating = req.body.rating;
      const result = await this.facilityService.addRating(facilitySlug, rating);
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

  // async addReview(req: Request, res: Response) {
  //   try {
  //     const facilitySlug = req.params.facility_slug;
  //     const result = await this.facilityService.addReview(
  //       facilitySlug,
  //       req.body
  //     );
  //     return sendResponse(
  //       res,
  //       { success: true, data: result },
  //       { statusCode: ResponseStatus.OK }
  //     );
  //   } catch (err: any) {
  //     if (!(err instanceof NotFound)) Logger.error(err);
  //     return sendExceptionResponse(res, err);
  //   }
  // }

  async profile(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const facilitySlug = req.params.facility_slug;
      const result = await this.facilityService.profile(
        FACILITYTYPE.CLINIC,
        req.page,
        req.xPublicUrl,
        facilitySlug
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

export default HospitalController;
