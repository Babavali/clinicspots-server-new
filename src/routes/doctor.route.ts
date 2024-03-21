import { Router } from "express";
import { container } from "../loaders/container";
import isAccountVerifiedMiddleware from "../middlewares/isAccountVerified.middleware";
const router = Router();

const docController = container.cradle.doctorController;

//@ts-ignore
router.get("/:doctor_slug/questions", docController.getDoctorAnswers);
//@ts-ignore
router.post("/:doctor_slug/review", isAccountVerifiedMiddleware, docController.addReview);
//@ts-ignore
router.get("/:doctor_slug/reviews", docController.getReviews);

router.get("/get-leads", docController.getDoctorLeads);
//@ts-ignore
router.get("/:doctor_slug", docController.getDoctorBySlug); // For India Listing

// Routes unrelated to doctor_slug
router.get("/doctor-analytics/:key", docController.getDoctorAnalytics);

export default router;
