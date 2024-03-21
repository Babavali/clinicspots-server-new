import { NextFunction, Request, Response } from "express";
import BadRequestException from "../exceptions/badRequest.exception";
import jwt from "jsonwebtoken";
import config from "../config";
import { container } from "../loaders/container";
import moment from "moment";

export default async function (req: Request, res: Response, next: NextFunction) {
    try {
        const authRepository = container.cradle.authRepository;
        const token = req.header("x-auth-token");

        if (!token) {
            next(new BadRequestException({ message: "Auth token not provided" }));
        }

        let tokenData;
        try {
            tokenData = jwt.verify(token!, config.app.key);
        } catch (error) {
            next(new BadRequestException({ message: "Invalid Token" }));
        }

        let user = await authRepository.findUserById(tokenData.id);

        if (user) {
            if (user.phone_verified_at >= moment().subtract(1, "days").format("YYYY-MM-DD HH:mm:ss")) {
                next();
            } else {
                return res.status(401).json({
                    success: false,
                    message: "Phone number not verified yet",
                    data: {
                        verified_at: user.phone_verified_at,
                    },
                });
            }
        } else {
            return res.status(401).json({
                success: false,
                message: "User ID not present",
            });
        }
    } catch (error: any) {
        return res.status(401).json({
            success: false,
            message: "Error verifying the user.",
        });
    }
}