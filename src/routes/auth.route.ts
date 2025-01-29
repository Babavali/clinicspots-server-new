import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const authController = container.cradle.authController;

//@ts-ignore
router.post("/send/otp", authController.sendOtp);
//@ts-ignore
router.post("/resend/otp", authController.resendOtp);
//@ts-ignore
router.post("/user/phone-number/login", authController.login);
//@ts-ignore
router.post("/google-auth", authController.googleAuthentication);
//@ts-ignore
router.post("/user/email/signup", authController.userSignup);
//@ts-ignore
router.post("/user/email/login", authController.userLogin);
//@ts-ignore
router.post("/user/phone-number/verification", authController.verification);

export default router;
