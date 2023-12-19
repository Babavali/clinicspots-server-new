import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const authController = container.cradle.authController;
//@ts-ignore
router.post("/send-otp", authController.sendOTP);
//@ts-ignore
router.post("/validate-otp", authController.validateOTP);
//@ts-ignore
router.post("/resend-otp", authController.resendOTP);
export default router;
