import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;

router.get("/:doctorSlug", docController.getDoctorBySlug); // For India Listing

export default router;
