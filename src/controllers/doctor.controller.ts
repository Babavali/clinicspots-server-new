import { AppDataSource } from "../loaders/dataSource";
import { Request, Response } from "express";
import { Specialization } from "../entity/specialization.entity";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import Logger from "../loaders/logger";
import { Area, Page, Service } from "../entity";
import { getQueryManager } from "../core/dataLayes/manager";
import { PageOptionsDto } from "../dtos";
import { NotFound } from "../exceptions";

const redis = require("redis");

// create and connect redis client to local instance.
let redisClient;

redisClient = redis.createClient();

redisClient.on("error", (error) => console.error(`Error : ${error}`));

redisClient.connect();

class DoctorController {
  protected doctorService = container.cradle.doctorService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;

  constructor() {
    this.getListingPages = this.getListingPages.bind(this);
    this.getAreaDoctorIds = this.getAreaDoctorIds.bind(this);
    this.getDoctorBySlug = this.getDoctorBySlug.bind(this);
    this.listing = this.listing.bind(this);
    this.addRating = this.addRating.bind(this);
    this.addReview = this.addReview.bind(this);
    this.getDoctorAnswers = this.getDoctorAnswers.bind(this);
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

          return {
            isValid: isAreaBelongsToCity && isServiceAreaPageEnabled,
            service: slugs[0],
            city_state_country: slugs[1],
            area: slugs[2],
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

          return {
            isValid: isAreaBelongsToCity && isSpecializationAreaPageEnabled,
            specialization: slugs[0],
            city_state_country: slugs[1],
            area: slugs[2],
          };
        },
      },
    };
  }

  async addRating(req: Request, res: Response) {
    try {
      const doctorSlug = req.params.doctorSlug;
      const rating = req.body.rating;
      const result = await this.doctorService.addRating(doctorSlug, rating);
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

  async addReview(req: Request, res: Response) {
    try {
      const doctorSlug = req.params.doctorSlug;
      const result = await this.doctorService.addReview(doctorSlug, req.body);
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

  async getDoctorAnswers(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const result = await this.doctorService.getDoctorAnswers(
        req.page,
        req.xPublicUrl,
        req?.params?.doctorSlug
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

  async listing(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const { pageType, city_state_country, specialization, service, area } =
        await this.validatePageSlugs.execute(
          req.originalUrl,
          req.params,
          this.validationRules()
        );

      const specializationOrService = specialization || service;

      const result = await this.doctorService.getDoctorListing(
        {
          specializationOrService,
          countryOrCity: city_state_country,
          area,
          pageType,
        },
        { customPage: req.page, xPublicUrl: req.xPublicUrl },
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

  /**
   *
   */
  async getDoctorBySlug(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctorSlug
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
