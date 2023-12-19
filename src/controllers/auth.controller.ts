import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class AuthController {
  protected authService = container.cradle.authService;
  constructor() {
    this.sendOTP = this.sendOTP.bind(this);
    this.validateOTP = this.validateOTP.bind(this);
    this.resendOTP = this.resendOTP.bind(this);
  }

  async sendOTP(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.sendOTP(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async resendOTP(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.resendOTP(req.body);
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async validateOTP(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.validateOTP(req.body);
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

export default AuthController;
