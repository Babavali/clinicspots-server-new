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
    this.rateAnswer = this.rateAnswer.bind(this);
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

  async rateAnswer(req: CustomRequest, res: Response) {
    try {
      const result = await this.utilityService.rateAnswer(
        parseInt(req.params.answerId as string, 10),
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
}

export default UtilityController;
