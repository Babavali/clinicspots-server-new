import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class UtilityController {
  protected utilityService = container.cradle.utilityService;
  constructor() {
    this.addClick = this.addClick.bind(this);
    this.getLocationFromCoordinates =
      this.getLocationFromCoordinates.bind(this);
    this.sendWhatsappTemplateMessage =
      this.sendWhatsappTemplateMessage.bind(this);
    this.sendEmail = this.sendEmail.bind(this);
    this.getFacilityLeads = this.getFacilityLeads.bind(this);
    this.generateAnswer = this.generateAnswer.bind(this);
    this.getAllPagesUrls = this.getAllPagesUrls.bind(this);
    this.translate = this.translate.bind(this);
    this.getDoctorLeads = this.getDoctorLeads.bind(this);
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
}

export default UtilityController;
