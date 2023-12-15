import { AppDataSource } from "../loaders/dataSource";
import { Request, Response } from "express";
import { Specialization } from "../entity/specialization.entity";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { Area, Service } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageOptionsDto } from "../dtos";
import { CustomRequest, FilteringObj } from "../utils/type";
import attachFilter from "../utils/attachFilter.util";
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
    this.bookAppointment = this.bookAppointment.bind(this);
  }

  protected validationRules() {
    return {
      service_country: {
        sluggable_types: ["Service", "Country"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          const service = await AppDataSource.createQueryBuilder()
            .select("services.has_country_page AS has_country_page")
            .from(Service, "services")
            .where({ id: slugs[0].sluggable_id })
            .getRawOne();
          return {
            isValid: service?.has_country_page === 1 || false,
            service: slugs[0],
            city_state_country: slugs[1],
          };
        },
      },
      service_city: {
        sluggable_types: ["Service", "City"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          const service = await AppDataSource.createQueryBuilder()
            .select("services.has_city_page AS has_city_page")
            .from(Service, "services")
            .where({ id: slugs[0].sluggable_id })
            .getRawOne();
          return {
            isValid: service?.has_city_page === 1 || false,
            service: slugs[0],
            city_state_country: slugs[1],
          };
        },
      },
      service_area: {
        sluggable_types: ["Service", "City", "Area"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          const service = await getQueryManager()
            .createQueryBuilder(Service, "services")
            .select("services.has_area_page AS has_area_page")
            .where("services.id = :id", { id: slugs[0].sluggable_id })
            .getRawOne();

          const isAreaBelongsToCity = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select("area.id AS id")
            .where("area.id = :areaId AND area.city_id = :cityId", {
              areaId: slugs[2].sluggable_id,
              cityId: slugs[1].sluggable_id,
            })
            .getRawOne();
          const isServiceAreaPageEnabled =
            service.has_area_page === 1 ? true : false;
          const area = await this.areaRepo.getAreaById(slugs[2].sluggable_id);

          return {
            isValid: isAreaBelongsToCity && isServiceAreaPageEnabled,
            service: slugs[0],
            city_state_country: slugs[1],
            area,
          };
        },
      },
      specialization_country: {
        sluggable_types: ["Specialization", "Country"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          const specialization = await AppDataSource.createQueryBuilder()
            .select("specializations.has_country_page AS has_country_page")
            .from(Specialization, "specializations")
            .where({ id: slugs[0].sluggable_id })
            .getRawOne();
          return {
            isValid: specialization?.has_country_page === 1 || false,
            specialization: slugs[0],
            city_state_country: slugs[1],
          };
        },
      },
      specialization_city: {
        sluggable_types: ["Specialization", "City"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          const specialization = await AppDataSource.createQueryBuilder()
            .select("specializations.has_city_page AS has_city_page")
            .from(Specialization, "specializations")
            .where({ id: slugs[0].sluggable_id })
            .getRawOne();
          return {
            isValid: specialization?.has_city_page === 1 || false,
            specialization: slugs[0],
            city_state_country: slugs[1],
          };
        },
      },
      specialization_area: {
        sluggable_types: ["Specialization", "City", "Area"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          const specialization = await getQueryManager()
            .createQueryBuilder(Specialization, "specializations")
            .select("specializations.has_area_page AS has_area_page")
            .where("specializations.id = :id", { id: slugs[0].sluggable_id })
            .getRawOne();

          const isAreaBelongsToCity = await getQueryManager()
            .createQueryBuilder(Area, "area")
            .select("area.id AS id")
            .where("area.id = :areaId AND area.city_id = :cityId", {
              areaId: slugs[2].sluggable_id,
              cityId: slugs[1].sluggable_id,
            })
            .getRawOne();

          const isSpecializationAreaPageEnabled =
            specialization.has_area_page === 1 ? true : false;

          const area = await this.areaRepo.getAreaById(slugs[2].sluggable_id);
          return {
            isValid: isAreaBelongsToCity && isSpecializationAreaPageEnabled,
            specialization: slugs[0],
            city_state_country: slugs[1],
            area,
          };
        },
      },
    };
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
        req.params?.doctor_slug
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
          this.validationRules()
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

  async getDoctorBySlug(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug,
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

  async getReviews(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug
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

  async getDoctorAnalytics(req: Request, res: Response) {
    try {
      const result = await this.doctorService.getDoctorAnalytics(
        req?.params?.key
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

  async bookAppointment(req: Request, res: Response) {
    try {
      const result = await this.doctorService.bookAppointment(
        parseInt(req?.params?.id as string, 10),
        req?.body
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
