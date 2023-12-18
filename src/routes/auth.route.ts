import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const authController = container.cradle.authController;
//@ts-ignore

router.post("/send-otp", authController.sendOTP);
export default router;
