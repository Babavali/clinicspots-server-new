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
class FacilityController {
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected categoryRepo = container.cradle.categoryRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected facilityService = container.cradle.facilityService;

  constructor() {
    this.listing = this.listing.bind(this);
    this.profile = this.profile.bind(this);
    this.addRating = this.addRating.bind(this);
    this.facilityDoctorsListing = this.facilityDoctorsListing.bind(this);
  }

  protected validationRules() {
    return {
      hospital_india: {
        sluggable_types: [],
        callback_validation: async (
          originalUrl: string,
          _slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          return {
            isValid: IsUrlContainHospital,
          };
        },
      },
      clinic_india: {
        sluggable_types: [],
        callback_validation: async (
          originalUrl: string,
          _slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clinics") > -1 ? true : false;
          return {
            isValid: IsUrlContainClinic,
          };
        },
      },
      hospital_category_india_listing: {
        sluggable_types: ["Category"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          if (slugs?.[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs[0]?.slug
            );

            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Hospital" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainHospital && IsCategoryHasListingType,
              category,
            };
          }
          return;
        },
      },
      clinic_category_india_listing: {
        sluggable_types: ["Category"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clincs") > -1 ? true : false;
          if (slugs?.[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs?.[0]?.slug
            );

            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Clinic" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainClinic && IsCategoryHasListingType,
              category: slugs[0],
            };
          }
          return;
        },
      },
      hospital_city_listing: {
        sluggable_types: ["City"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          return {
            isValid: IsUrlContainHospital,
            city_state_country: slugs[0],
          };
        },
      },
      clinic_city_listing: {
        sluggable_types: ["City"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clinics") > -1 ? true : false;
          return {
            isValid: IsUrlContainClinic,
            city_state_country: slugs[0],
          };
        },
      },
      hospital_area_listing: {
        sluggable_types: ["City", "Area"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const area = await this.areaRepo.getAreaBySlug(slugs?.[1]?.slug);
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          return {
            isValid: IsUrlContainHospital,
            city_state_country: slugs[0],
            area,
          };
        },
      },
      clinic_area_listing: {
        sluggable_types: ["City", "Area"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const area = await this.areaRepo.getAreaBySlug(slugs?.[1]?.slug);
          const IsUrlContainClinic =
            originalUrl.indexOf("/clinics") > -1 ? true : false;
          return {
            isValid: IsUrlContainClinic,
            city_state_country: slugs[0],
            area,
          };
        },
      },
      hospital_state_listing: {
        sluggable_types: ["State"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          return {
            isValid: IsUrlContainHospital,
            city_state_country: slugs[0],
          };
        },
      },
      clinic_state_listing: {
        sluggable_types: ["State"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clinics") > -1 ? true : false;
          return {
            isValid: IsUrlContainClinic,
            city_state_country: slugs[0],
          };
        },
      },
      hospital_country_listing: {
        sluggable_types: ["Country"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          return {
            isValid: IsUrlContainHospital,
            city_state_country: slugs[0],
          };
        },
      },
      clinic_country_listing: {
        sluggable_types: ["Country"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clinics") > -1 ? true : false;
          return {
            isValid: IsUrlContainClinic,
            city_state_country: slugs[0],
          };
        },
      },
      hospital_category_city_listing: {
        sluggable_types: ["Category", "City"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          if (slugs[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs?.[0]?.slug
            );
            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Hospital" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainHospital && IsCategoryHasListingType,
              city_state_country: slugs[1],
              category,
            };
          }
          return;
        },
      },
      clinic_category_city_listing: {
        sluggable_types: ["Category", "City"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clinics") > -1 ? true : false;
          if (slugs[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs?.[0]?.slug
            );
            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Clinic" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;

            return {
              isValid: IsUrlContainClinic && IsCategoryHasListingType,
              city_state_country: slugs[1],
              category,
            };
          }
          return;
        },
      },
      hospital_category_state_listing: {
        sluggable_types: ["Category", "State"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;
          if (slugs[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs?.[0]?.slug
            );
            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Hospital" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainHospital && IsCategoryHasListingType,
              city_state_country: slugs[1],
              category,
            };
          }
          return {
            isValid: false,
          };
        },
      },
      clinic_category_state_listing: {
        sluggable_types: ["Category", "State"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/clincs") > -1 ? true : false;
          if (slugs[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs?.[0]?.slug
            );
            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Clinic" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainHospital && IsCategoryHasListingType,
              city_state_country: slugs[1],
              category,
            };
          }
          return {
            isValid: false,
          };
        },
      },
      hospital_category_country_listing: {
        sluggable_types: ["Category", "Country"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainHospital =
            originalUrl.indexOf("/hospitals") > -1 ? true : false;

          if (slugs[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs[0]?.slug
            );

            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Hospital" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainHospital && IsCategoryHasListingType,
              city_state_country: slugs[1],
              category,
            };
          }
          throw new Error("Second Element in array should be of type Category");
        },
      },
      clinic_category_country_listing: {
        sluggable_types: ["Category", "Country"],
        with_sluggable: true,
        callback_validation: async (
          originalUrl: string,
          slugs: { slug: string }
        ) => {
          const IsUrlContainClinic =
            originalUrl.indexOf("/clincs") > -1 ? true : false;
          if (slugs[0]?.sluggable_type === "Category") {
            // Second element in slugs array will always be category
            const category = await this.categoryRepo.getCategoryBySlug(
              slugs[0]?.slug
            );
            const IsCategoryHasListingType =
              category?.category_facility_listing_type === "Clinic" ||
              category?.category_facility_listing_type === "Both"
                ? true
                : false;
            return {
              isValid: IsUrlContainClinic && IsCategoryHasListingType,
              city_state_country: slugs[1],
              category,
            };
          }
          throw new Error("Second Element in array should be of type Category");
        },
      },
    };
  }

  async facilityDoctorsListing(
    req: Request & { page: Page; x_public_url: string },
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
        req.page,
        req.x_public_url,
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

  async profile(
    req: Request & { page: Page; x_public_url: string },
    res: Response
  ) {
    try {
      const facilitySlug = req.params.facility_slug;
      const result = await this.facilityService.profile(
        req.page,
        req.x_public_url,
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

  async listing(
    req: Request & { page: Page; x_public_url: string },
    res: Response
  ) {
    try {
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });

      const { pageType, category, city_state_country, area } =
        await this.validatePageSlugs.execute(
          req.originalUrl,
          req.params,
          this.validationRules()
        );

      const result = await this.facilityService.listing(
        req.page,
        req.x_public_url,
        {
          pageType,
          category,
          city_state_country,
          area,
        },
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

export default FacilityController;
