import { Request, Response } from "express";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { Page, Slug, State } from "../entity";
import { AppDataSource } from "../loaders/dataSource";
class CostController {
  protected costService = container.cradle.costService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;

  constructor() {
    this.cityCostPage = this.cityCostPage.bind(this);
    this.countryCostPage = this.countryCostPage.bind(this);
    this.costCountryListingPage = this.costCountryListingPage.bind(this);
    this.costCategoryListingPage = this.costCategoryListingPage.bind(this);
    this.costListingPage = this.costListingPage.bind(this);
  }

  protected validationRulesCategoryListing() {
    return {
      category: {
        sluggable_types: ["Category"],
        with_sluggable: true,
      },
      category_country: {
        sluggable_types: ["Category", "Country"],
        with_sluggable: true,
      },
      category_country_city: {
        sluggable_types: ["Category", "Country", "City"],
        with_sluggable: true,
        callback_validation: async (
          _originalUrl: string,
          slugs: { slug: string }
        ) => {
          let citySlugObj = await AppDataSource.createQueryBuilder(
            Slug,
            "slugs"
          )
            .select("slugs")
            .where("slug = :slug", { slug: slugs[2] })
            .orderBy("slugs.sluggable_type", "DESC")
            .getOne();

          const state = await AppDataSource.createQueryBuilder(State, "state")
            .select(["state.country_id"])
            .where("state.id = :id", { id: citySlugObj?.sluggable_id })
            .getRawOne();
          return state;
        },
      },
    };
  }

  async costCategoryListingPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const category = req.params?.category;
      const country = req.params?.country;
      const city = req.params?.city;
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        this.validationRulesCategoryListing()
      );

      const result = await this.costService.costCategoryListingPage(
        req.page,
        req.xPublicUrl,
        pageType,
        category,
        country,
        city
      );
      if (result)
        return sendResponse(
          res,
          { success: true, data: result },
          { statusCode: ResponseStatus.OK }
        );
      else
        return sendResponse(
          res,
          { success: false, data: "No data found" },
          { statusCode: ResponseStatus.NOT_FOUND }
        );
    } catch (err: any) {
      Logger.error(err);
      return sendExceptionResponse(res, err);
    }
  }

  protected validationRulesCostListing() {
    return {
      all: {
        sluggable_types: [],
        with_sluggable: false,
      },
      country: {
        sluggable_types: ["Country"],
        with_sluggable: true,
      },
    };
  }

  async costListingPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const result = await this.costService.costCountryListingPage(
        req.page,
        "all",
        req.xPublicUrl,
        "india"
      );
      if (result)
        return sendResponse(
          res,
          { success: true, data: result },
          { statusCode: ResponseStatus.OK }
        );
      else
        return sendResponse(
          res,
          { success: false, data: "No data found" },
          { statusCode: ResponseStatus.NOT_FOUND }
        );
    } catch (err: any) {
      Logger.error(err);
      return sendExceptionResponse(res, err);
    }
  }

  async costCountryListingPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const country = req.params?.country;
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        this.validationRulesCostListing()
      );
      console.log(pageType);

      const result = await this.costService.costCountryListingPage(
        req.page,
        pageType,
        req.xPublicUrl,
        country
      );
      if (result)
        return sendResponse(
          res,
          { success: true, data: result },
          { statusCode: ResponseStatus.OK }
        );
      else
        return sendResponse(
          res,
          { success: false, data: "No data found" },
          { statusCode: ResponseStatus.NOT_FOUND }
        );
    } catch (err: any) {
      Logger.error(err);
      return sendExceptionResponse(res, err);
    }
  }

  async cityCostPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;
      const city = req.params?.city;

      const result = await this.costService.cityCostPage(
        req.page,
        req.xPublicUrl,
        service,
        country,
        city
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

  async countryCostPage(
    req: Request & { page: Page; xPublicUrl: string },
    res: Response
  ) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;

      const result = await this.costService.countryCostPage(
        req.page,
        req.xPublicUrl,
        service,
        country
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

export default CostController;
