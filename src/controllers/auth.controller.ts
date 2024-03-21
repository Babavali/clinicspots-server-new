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
        this.signup = this.signup.bind(this);
        this.login = this.login.bind(this);
        this.resendOtp = this.resendOtp.bind(this);
        this.googleAuthentication = this.googleAuthentication.bind(this);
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

    async signup(req: CustomRequest, res: Response) {
        try {
            const isVerifiedAndSaved = await this.authService.signup(req.body);

            return sendResponse(
                res,
                { success: true, data: isVerifiedAndSaved },
                { statusCode: ResponseStatus.OK }
            );
        } catch (err: any) {
            return sendExceptionResponse(req, res, err);
        }
    }

    async login(req: CustomRequest, res: Response) {
        try {
            const loginOtp = await this.authService.login(
                req.body?.phone_number,
                req.body?.otp
            );

            return sendResponse(
                res,
                { success: true, data: loginOtp },
                { statusCode: ResponseStatus.OK }
            );
        } catch (err: any) {
            return sendExceptionResponse(req, res, err);
        }
    }

    async resendOtp(req: CustomRequest, res: Response) {
        try {
            const resent = await this.authService.resendOtp(
                req.body?.phone_number
            );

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
            const loginOtp = await this.authService.googleAuthentication(req.body);

            return sendResponse(
                res,
                { success: true, data: loginOtp },
                { statusCode: ResponseStatus.OK }
            );
        } catch (err: any) {
            return sendExceptionResponse(req, res, err);
        }
    }
}

export default AuthController;
