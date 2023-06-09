import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;

//@ts-ignore
router.get("/:doctorSlug", docController.getDoctorBySlug); // For India Listing
router.post("/:doctorSlug/rating", docController.addRating);
//@ts-ignore
router.get("/:doctorSlug/questions", docController.getDoctorAnswers);

export default router;
