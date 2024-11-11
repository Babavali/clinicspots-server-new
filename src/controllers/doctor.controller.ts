import { Request, Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import { CustomRequest, FilteringObj } from "../utils/type";
import attachFilter from "../utils/attachFilter.util";
import { validationRulesDoctorListing } from "../utils/validationRules";
class DoctorController {
  protected doctorService = container.cradle.doctorService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected areaRepo = container.cradle.areaRepo;

  constructor() {
    this.getListingPages = this.getListingPages.bind(this);
    this.getAreaDoctorIds = this.getAreaDoctorIds.bind(this);
    this.getDoctorBySlug = this.getDoctorBySlug.bind(this);
    this.listing = this.listing.bind(this);
    this.addReview = this.addReview.bind(this);
    this.getDoctorAnswers = this.getDoctorAnswers.bind(this);
    this.getReviews = this.getReviews.bind(this);
    this.getDoctorAnalytics = this.getDoctorAnalytics.bind(this);
    this.getDoctorLeads = this.getDoctorLeads.bind(this);
    this.getDoctorLeadDistribution = this.getDoctorLeadDistribution.bind(this);
    this.getReviewedBlogs = this.getReviewedBlogs.bind(this);
    this.getDoctorActivity = this.getDoctorActivity.bind(this);
    this.getBookAppointmentPage = this.getBookAppointmentPage.bind(this);
    this.searchListingPages = this.searchListingPages.bind(this);
  }

  async addReview(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.addReview(
        req.params.doctor_slug,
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

  async getDoctorAnswers(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorAnswers(
        req.page,
        req.xPublicUrl,
        req.params?.doctor_slug,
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

  async listing(
    req: CustomRequest & {
      query: FilteringObj;
      device: any;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const { pageType, cityStateCountryId, specialization, service, area } =
        await this.validatePageSlugs.execute(
          req.originalUrl,
          req.params,
          validationRulesDoctorListing()
        );

      const specializationOrService = specialization || service;

      const result = await this.doctorService.getDoctorListing(
        {
          specializationOrService,
          countryOrCity: cityStateCountryId,
          area,
          pageType,
        },
        { customPage: req.page, xPublicUrl: req.xPublicUrl },
        pageOptionsDto,
        req.query?.lang_code as string,
        filteringObj,
        req.device.type,
        req.query.is_new,
        parseInt(req.query.docCount as string, 10)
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

  async getDoctorBySlug(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug,
        req.device.type,
        req.query.lang_code as string,
        3,
        req.previousURL,
        4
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

  async getReviews(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug,
        req.device.type,
        req.query.lang_code as string,
        undefined,
        undefined,
        4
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
        perPage: parseInt(req.query?.per_page as string, 10) || 5,
      });
      const result = await this.doctorService.getDoctorAnalytics(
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

  async getDoctorLeadDistribution(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 5,
      });
      const result = await this.doctorService.getDoctorLeadDistribution(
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

  async getDoctorLeads(
    req: Request & {
      query: {
        url: string;
      };
    },
    res: Response
  ) {
    try {
      const result = await this.doctorService.getDoctorLeads(
        [req.query.url],
        undefined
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

  async getReviewedBlogs(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug,
        req.device.type,
        req.query.lang_code as string,
        4,
        undefined,
        undefined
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

  async getDoctorActivity(req: Request, res: Response) {
    try {
      const filteringObj = attachFilter(req.body.filteringObj);
      const result = await this.doctorService.getDoctorActivity(
        req.body,
        filteringObj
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
  async getBookAppointmentPage(req: CustomRequest, res: Response) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const result = await this.doctorService.getBookAppointmentPage(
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

  async searchListingPages(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.searchListingPages(
        parseInt(req.params.id as string, 10)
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

  /**
   * ---------------------------
   * For Mobile App ------------
   * ---------------------------
   */

  async getAreaDoctorIds(req: Request, res: Response) {
    const doctorIds = await this.doctorService.getAreaDoctorIds(
      parseInt(req?.query?.areaId as string, 10),
      parseInt(req?.query?.serviceId as string, 10),
      parseInt(req?.query?.doctorId as string, 10)
    );
    res.status(200).json(doctorIds);
  }

  async getListingPages(req: Request, res: Response) {
    const doctorIds = await this.doctorService.getListingPages(
      parseInt(req?.query?.doctorId as string, 10)
    );
    res.status(200).json(doctorIds);
  }
}

export default DoctorController;
