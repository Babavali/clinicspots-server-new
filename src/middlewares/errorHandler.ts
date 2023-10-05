import { NextFunction, Request, Response } from "express";
import { sendExceptionResponse } from "../utils/responses.util";
export default (err: any, req: Request, res: Response, _next: NextFunction) => {
  sendExceptionResponse(req, res, err);
};
