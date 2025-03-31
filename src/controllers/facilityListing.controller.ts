import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import { CustomRequest } from "../utils/type";
import { validationRulesFacilityListing } from "../utils/validationRules";
class FacilityController {
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected categoryRepo = container.cradle.categoryRepo;
  protected areaRepo = container.cradle.areaRepo;
  protected facilityService = container.cradle.facilityService;

  constructor() {
    this.listing = this.listing.bind(this);
  }

  async listing(req: CustomRequest, res: Response) {
    try {
      if (res.headersSent) {
        return;
      }

      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });

      const { pageType, category, cityStateCountryId, area } =
        await this.validatePageSlugs.execute(
          req.originalUrl,
          req.params,
          validationRulesFacilityListing()
        );

      const result = await this.facilityService.listing(
        req.page,
        req.xPublicUrl,
        {
          pageType,
          category,
          cityStateCountryId,
          area,
        },
        pageOptionsDto,
        req.device.type,
        parseInt(req.query.is_new as string, 10),
        req.query?.lang_code as string
      );

      if (res.headersSent) {
        return;
      }

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      if (res.headersSent) {
        return;
      }
      return sendExceptionResponse(req, res, err);
    }
  }
}

export default FacilityController;
