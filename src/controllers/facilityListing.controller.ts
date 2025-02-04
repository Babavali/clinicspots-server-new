import { Request, Response, NextFunction } from "express";
import { container } from "../loaders/container";
import { InternalException } from "../exceptions";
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
    this.getAllFacilities = this.getAllFacilities.bind(this);
  }

  async listing(req: CustomRequest, res: Response) {
    try {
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

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }
  async getAllFacilities(_req: Request, res: Response, next: NextFunction) {
    console.log("getAllFacilities in controller");

    try {
        console.log("getAllFacilities in controller inside try");
        console.log("facilityService instance:", this.facilityService);

        if (!this.facilityService) {
            console.error("❌ facilityService is undefined. Check dependency injection.");
            throw new Error("facilityService is not injected");
        }

        const facilities = await this.facilityService.getAllFacilities();
        return res.status(200).json({ success: true, data: facilities });
    } catch (error) {
        console.error("🚨 Error calling facilityService.getAllFacilities:", error);
        next(new InternalException({ message: "Error fetching facilities" }));
    }
  }
}

export default FacilityController;
