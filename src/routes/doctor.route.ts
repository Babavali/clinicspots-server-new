import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;

//@ts-ignore
router.get("/:doctorSlug", docController.getDoctorBySlug); // For India Listing
//@ts-ignore
router.get("/:doctorSlug/questions", docController.getDoctorAnswers);
router.post("/:doctor_slug/review", docController.addReview);

export default router;
