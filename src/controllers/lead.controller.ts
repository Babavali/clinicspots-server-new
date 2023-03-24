import { Request, Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import Logger from "../loaders/logger";
class LeadController {
  protected leadService = container.cradle.leadService;
  constructor() {
    this.addLead = this.addLead.bind(this);
    this.addDoctorLead = this.addDoctorLead.bind(this);
    this.addPartnerLead = this.addPartnerLead.bind(this);
    this.addContactUsLead = this.addContactUsLead.bind(this);
  }

  async addLead(req: Request, res: Response) {
    try {
      const result = await this.leadService.addLead(req.body);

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

  async addDoctorLead(req: Request, res: Response) {
    try {
      const result = await this.leadService.addDoctorLead(req?.body);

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

  async addPartnerLead(req: Request, res: Response) {
    try {
      const result = await this.leadService.addPartnerLead(req?.body);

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

  async addContactUsLead(req: Request, res: Response) {
    try {
      const result = await this.leadService.addContactUsLead(req?.body);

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

export default LeadController;
