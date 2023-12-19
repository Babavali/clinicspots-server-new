import { Router } from "express";
import { container } from "../loaders/container";
import authMiddleware from "../middlewares/auth.middleware";
const router = Router();

const docController = container.cradle.doctorController;

//@ts-ignore
router.get("/:doctor_slug", docController.getDoctorBySlug); // For India Listing
//@ts-ignore
router.get("/:doctor_slug/questions", docController.getDoctorAnswers);
//@ts-ignore
router.post("/:doctor_slug/review", docController.addReview);
//@ts-ignore
router.get("/:doctor_slug/reviews", docController.getReviews);

router.get("/doctor-analytics/:key", docController.getDoctorAnalytics);

router.post("/appointment/:id", authMiddleware, docController.bookAppointment);

export default router;
