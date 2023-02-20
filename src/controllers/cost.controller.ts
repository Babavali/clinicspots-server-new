import { Request, Response } from "express";
import { container } from "../loaders/container";
import Logger from "../loaders/logger";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
class CostController {
  protected costService = container.cradle.costService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;

  constructor() {
    this.cityCostPage = this.cityCostPage.bind(this);
    this.countryCostPage = this.countryCostPage.bind(this);
    this.costCountryListingPage = this.costCountryListingPage.bind(this);
    this.costListingPage = this.costListingPage.bind(this);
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

  async costListingPage(_req: Request, res: Response) {
    try {
      const result = await this.costService.costCountryListingPage(
        "all",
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

  async costCountryListingPage(req: Request, res: Response) {
    try {
      const country = req.params?.country;
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        this.validationRulesCostListing()
      );

      const result = await this.costService.costCountryListingPage(
        pageType,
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

  async cityCostPage(req: Request, res: Response) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;
      const city = req.params?.city;

      const result = await this.costService.cityCostPage(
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

  async countryCostPage(req: Request, res: Response) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;

      const result = await this.costService.countryCostPage(service, country);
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
