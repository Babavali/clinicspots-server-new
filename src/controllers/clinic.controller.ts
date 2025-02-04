import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import { FACILITY_TYPE } from "../utils/enums/facilityType.enum";
import { CustomRequest } from "../utils/type";
class HospitalController {
  protected facilityService = container.cradle.facilityService;

  constructor() {
    this.profile = this.profile.bind(this);
    this.addReview = this.addReview.bind(this);
    this.getReviews = this.getReviews.bind(this);
    this.facilityDoctorsListing = this.facilityDoctorsListing.bind(this);
  }

  async getReviews(req: CustomRequest, res: Response) {
    try {
      const facilitySlug = req.params.facility_slug;
      const result = await this.facilityService.profile(
        req.page,
        req.xPublicUrl,
        facilitySlug,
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

  async facilityDoctorsListing(req: CustomRequest, res: Response) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });

      const facilitySlug = req.params.facility_slug;
      const categorySlug = req.params.category;

      const result = await this.facilityService.facilityDoctorsListing(
        FACILITY_TYPE.CLINIC,
        req.page,
        req.xPublicUrl,
        facilitySlug,
        categorySlug,
        pageOptionsDto,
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

  async addReview(req: CustomRequest, res: Response) {
    try {
      const facilitySlug = req.params.facility_slug;
      const result = await this.facilityService.addReview(
        facilitySlug,
        req.body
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

  async profile(req: CustomRequest, res: Response) {
    try {
      const facilitySlug = req.params.facility_slug;
      const result = await this.facilityService.profile(
        req.page,
        req.xPublicUrl,
        facilitySlug,
        req.device.type,
        req.query.lang_code as string,
        3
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

export default HospitalController;
