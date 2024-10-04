import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class SearchController {
  protected searchService = container.cradle.searchService;
  constructor() {
    this.search = this.search.bind(this);
    this.searchServices = this.searchServices.bind(this);
    this.searchSpecialities = this.searchSpecialities.bind(this);
    this.searchLocations = this.searchLocations.bind(this);
    this.searchExactSlug = this.searchExactSlug.bind(this);
    this.searchDoctorById = this.searchDoctorById.bind(this);
    this.searchFacilityById = this.searchFacilityById.bind(this);
    this.searchAssociatedFacilitiesByDoctorId =
      this.searchAssociatedFacilitiesByDoctorId.bind(this);
    this.searchQuestions = this.searchQuestions.bind(this);
    this.searchSpecializations = this.searchSpecializations.bind(this);
    this.searchCities = this.searchCities.bind(this);
    this.elasticSearch = this.elasticSearch.bind(this);
    this.uploadDataElasticSearch = this.uploadDataElasticSearch.bind(this);
  }

  async search(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.search(keyword as string);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async searchServices(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const doctorId = parseInt(req.query?.doctor_id as string, 10);

      const result = await this.searchService.searchServices(
        keyword as string,
        doctorId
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

  async searchSpecialities(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.searchSpecialities(
        keyword as string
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

  async searchLocations(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.searchLocations(
        keyword as string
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

  async searchExactSlug(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const city = req.query?.city;
      const state = req.query?.state;
      const result = await this.searchService.searchExactSlug(
        keyword as string,
        city as string,
        state as string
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

  async searchDoctorById(req: CustomRequest, res: Response) {
    try {
      const doctorId = req.params?.id;
      const result = await this.searchService.searchDoctorById(
        doctorId as string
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

  async searchFacilityById(req: CustomRequest, res: Response) {
    try {
      const doctorId = req.params?.id;
      const result = await this.searchService.searchFacilityById(
        doctorId as string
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

  async searchQuestions(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.searchQuestions(
        keyword as string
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

  async searchAssociatedFacilitiesByDoctorId(
    req: CustomRequest,
    res: Response
  ) {
    try {
      const doctorId = req.params?.doctor_id;
      const result =
        await this.searchService.searchAssociatedFacilitiesByDoctorId(
          parseInt(doctorId, 10)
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

  async searchSpecializations(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;

      const result = await this.searchService.searchSpecializations(
        keyword as string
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

  async searchCities(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;

      const result = await this.searchService.searchCities(keyword as string);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async elasticSearch(req: CustomRequest, res: Response) {
    try {
      const keyword = req.query?.keyword;
      const result = await this.searchService.elasticSearch(keyword as string);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async uploadDataElasticSearch(req: CustomRequest, res: Response) {
    try {
      const result = await this.searchService.uploadDataElasticSearch();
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

export default SearchController;
