import { Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { CustomRequest } from "../utils/type";
class UserController {
  protected userService = container.cradle.userService;
  constructor() {
    this.getUserDetails = this.getUserDetails.bind(this);
    this.editUserDetails = this.editUserDetails.bind(this);
  }

  async getUserDetails(req: CustomRequest, res: Response) {
    try {
      const result = await this.userService.getUserDetails(
        parseInt(req.params.id as string, 10)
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

  async editUserDetails(req: CustomRequest, res: Response) {
    try {
      await this.userService.editUserDetails(
        parseInt(req.params.id as string, 10),
        req.body
      );

      return sendResponse(
        res,
        { success: true },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }
}

export default UserController;
