import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class LeadController {
  protected leadService = container.cradle.leadService;
  constructor() {
    this.addLead = this.addLead.bind(this);
    this.addDoctorLead = this.addDoctorLead.bind(this);
    this.addPartnerLead = this.addPartnerLead.bind(this);
    this.addContactUsLead = this.addContactUsLead.bind(this);
  }

  async addLead(req: CustomRequest, res: Response) {
    try {
      const result = await this.leadService.addLead(req.body);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async addDoctorLead(req: CustomRequest, res: Response) {
    try {
      const result = await this.leadService.addDoctorLead(req?.body);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async addPartnerLead(req: CustomRequest, res: Response) {
    try {
      const result = await this.leadService.addPartnerLead(req?.body);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async addContactUsLead(req: CustomRequest, res: Response) {
    try {
      const result = await this.leadService.addContactUsLead(req?.body);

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

export default LeadController;
