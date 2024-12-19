import { Request, Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import { FilteringObj } from "../utils/type";
import attachFilter from "../utils/attachFilter.util";
class AnalyticsController {
  protected analyticsService = container.cradle.analyticsService;

  constructor() {
    this.getDoctorAnalytics = this.getDoctorAnalytics.bind(this);
    this.getFacilityAnalytics = this.getFacilityAnalytics.bind(this);
    this.getOrganizationAnalytics = this.getOrganizationAnalytics.bind(this);
  }

  async getDoctorAnalytics(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const result = await this.analyticsService.getDoctorAnalytics(
        req?.params?.key,
        filteringObj,
        pageOptionsDto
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

  async getFacilityAnalytics(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const result = await this.analyticsService.getFacilityAnalytics(
        req?.params?.key,
        filteringObj,
        pageOptionsDto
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

  async getOrganizationAnalytics(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const result = await this.analyticsService.getOrganizationAnalytics(
        req?.params?.key,
        filteringObj,
        pageOptionsDto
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

export default AnalyticsController;
