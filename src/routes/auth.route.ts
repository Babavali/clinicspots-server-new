import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const authController = container.cradle.authController;

//@ts-ignore
router.post("/send/otp", authController.sendOtp);
//@ts-ignore
router.post("/resend/otp", authController.resendOtp);
//@ts-ignore
router.post("/signup", authController.signup);
//@ts-ignore
router.post("/login", authController.login);
//@ts-ignore
router.post("/google-auth", authController.googleAuthentication);

export default router;
