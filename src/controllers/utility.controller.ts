import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest, FilteringObj } from "../utils/type";
import attachFilter from "../utils/attachFilter.util";
import { PageOptionsDto } from "../dtos";
class UtilityController {
  protected utilityService = container.cradle.utilityService;
  constructor() {
    this.addClick = this.addClick.bind(this);
    this.getLocationFromCoordinates =
      this.getLocationFromCoordinates.bind(this);
    this.sendWhatsappTemplateMessage =
      this.sendWhatsappTemplateMessage.bind(this);
    this.sendCustomWhatsappMessage =
      this.sendCustomWhatsappMessage.bind(this);
    this.sendEmail = this.sendEmail.bind(this);
    this.getFacilityLeads = this.getFacilityLeads.bind(this);
    this.generateAnswer = this.generateAnswer.bind(this);
    this.getAllPagesUrls = this.getAllPagesUrls.bind(this);
    this.voteAnswer = this.voteAnswer.bind(this);
    this.translate = this.translate.bind(this);
    this.getDoctorLeads = this.getDoctorLeads.bind(this);
    this.getFacilityLeadDistribution =
      this.getFacilityLeadDistribution.bind(this);
    this.verifyUser = this.verifyUser.bind(this);
    this.getDoctorDetails = this.getDoctorDetails.bind(this);
    this.bookAppointment = this.bookAppointment.bind(this);
    this.reviewChangeChatgpt = this.reviewChangeChatgpt.bind(this);
    this.getAllCategoriesServices = this.getAllCategoriesServices.bind(this);
    this.getAllCategoriesSpecializations =
      this.getAllCategoriesSpecializations.bind(this);
    this.getOrganizationLeadDistribution =
      this.getOrganizationLeadDistribution.bind(this);
    this.getOrganizationFacilities = this.getOrganizationFacilities.bind(this);
    this.getDoctorVisitsByFacilityId =
      this.getDoctorVisitsByFacilityId.bind(this);
    this.getAllCategories = this.getAllCategories.bind(this);
    this.getSpecializationHubPage = this.getSpecializationHubPage.bind(this);
  }

  async addClick(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.addClick(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getLocationFromCoordinates(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getLocationFromCoordinates(
        req.query?.latitude as string,
        req.query?.longitude as string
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

  async sendWhatsappTemplateMessage(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.sendWhatsappTemplateMessage(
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

  async sendCustomWhatsappMessage(req: CustomRequest, res: Response) {
    try {
      const { phone, templateName, languageCode, components } = req.body;
  
      const result = await this.utilityService.sendCustomWhatsappMessage({
        phone,
        templateName,
        languageCode,
        components,
      });
  
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async sendEmail(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.sendEmail(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getFacilityLeadDistribution(
    req: Request & {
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
      const result = await this.utilityService.getFacilityLeadDistribution(
        //@ts-ignore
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
      //@ts-ignore
      return sendExceptionResponse(req, res, err);
    }
  }

  async getOrganizationLeadDistribution(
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
      const result = await this.utilityService.getOrganizationLeadDistribution(
        //@ts-ignore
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
      //@ts-ignore
      return sendExceptionResponse(req, res, err);
    }
  }

  async getFacilityLeads(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getFacilityLeads([
        //@ts-ignore
        req.query.url,
      ]);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorLeads(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getDoctorLeads([
        //@ts-ignore
        req.query.url,
      ]);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async generateAnswer(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.generateAnswer(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getAllPagesUrls(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getAllPagesUrls();
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async translate(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.translate(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async verifyUser(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.verifyUser(req.body.phone);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async bookAppointment(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.bookAppointment(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async voteAnswer(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.voteAnswer(
        parseInt(req.params.answerId as string, 10),
        req.body.type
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

  async getDoctorDetails(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getDoctorDetails(
        parseInt(req.params.facilityId as string, 10),
        req.params.doctorSlug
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

  async reviewChangeChatgpt(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.reviewChangeChatgpt(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }

  async getAllCategoriesServices(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getAllCategoriesServices();
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }

  async getAllCategories(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getAllCategories();
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }

  async getAllCategoriesSpecializations(req: CustomRequest, res: Response) {
    try {
      const result =
        await this.utilityService.getAllCategoriesSpecializations();
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }

  async getOrganizationFacilities(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getOrganizationFacilities(
        req.params.key
      );
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorVisitsByFacilityId(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getDoctorVisitsByFacilityId(
        parseInt(req.params.id as string, 10)
      );
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }

  async getSpecializationHubPage(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.getSpecializationHubPage(
        req.params.slug,
        parseInt(req.query.city_id as string, 10)
      );
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      sendExceptionResponse(req, res, err);
    }
  }
}

export default UtilityController;
