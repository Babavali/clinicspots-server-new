import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
import {
  validationRulesCategoryListing,
  validationRulesCostListing,
} from "../utils/validationRules";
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

  async costCategoryListingPage(req: CustomRequest, res: Response) {
    try {
      const category = req.params?.category;
      const country = req.params?.country;
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        validationRulesCategoryListing()
      );

      const result = await this.costService.costCategoryListingPage(
        req.page,
        req.xPublicUrl,
        pageType,
        category,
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
      return sendExceptionResponse(req, res, err);
    }
  }

  async costListingPage(req: CustomRequest, res: Response) {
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
      return sendExceptionResponse(req, res, err);
    }
  }

  async costCountryListingPage(req: CustomRequest, res: Response) {
    try {
      const country = req.params?.country;
      const { pageType } = await this.validatePageSlugs.execute(
        req.originalUrl,
        req.params,
        validationRulesCostListing()
      );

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
      return sendExceptionResponse(req, res, err);
    }
  }

  async cityCostPage(req: CustomRequest, res: Response) {
    try {
      const service = req.params?.service_slug;
      const country = req.params?.country;
      const city = req.params?.city;

      const result = await this.costService.cityCostPage(
        req.page,
        req.xPublicUrl,
        service,
        country,
        city,
        req.query.lang_code as string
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

  async countryCostPage(req: CustomRequest, res: Response) {
    try {
      const result = await this.costService.countryCostPage(
        req.page,
        req.xPublicUrl,
        req.params?.service_slug,
        req.params?.country_slug,
        req.query.lang_code as string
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

export default CostController;
