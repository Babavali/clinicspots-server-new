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
    this.sendOtp = this.sendOtp.bind(this);
    this.login = this.login.bind(this);
    this.resendOtp = this.resendOtp.bind(this);
    this.googleAuthentication = this.googleAuthentication.bind(this);
    this.userLogin = this.userLogin.bind(this);
    this.userSignup = this.userSignup.bind(this);
    this.verification = this.verification.bind(this);
  }

  async sendOtp(req: CustomRequest, res: Response) {
    try {
      const isOtpSent = await this.authService.sendOtp(req.body);

      return sendResponse(
        res,
        { success: true, data: isOtpSent },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async login(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.login(
        req.body?.phone_number,
        req.body?.otp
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

  async verification(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.verification(
        req.body?.phone_number,
        req.body?.otp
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

  async resendOtp(req: CustomRequest, res: Response) {
    try {
      const resent = await this.authService.resendOtp(req.body?.phone_number);

      return sendResponse(
        res,
        { success: true, data: resent },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async googleAuthentication(req: CustomRequest, res: Response) {
    try {
      await this.authService.googleAuthentication(req.body);

      return sendResponse(
        res,
        { success: true },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async userLogin(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.userLogin(req.body);
      if (result) {
        return sendResponse(
          res,
          { success: true, data: result },
          { statusCode: ResponseStatus.OK }
        );
      }
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async userSignup(req: CustomRequest, res: Response) {
    try {
      const result = await this.authService.userSignup(req.body);
      if (result) {
        return sendResponse(
          res,
          { success: true, data: result },
          { statusCode: ResponseStatus.OK }
        );
      }
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }
}

export default AuthController;
