import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;

router.get(
  "/:specialization_or_service/:country_or_city",
  docController.listing
);

router.get(
  "/:specialization_or_service/:country_or_city/:area",
  docController.listing
);

router.get("/:doctorSlug", docController.getDoctorBySlug); // For India Listing

export default router;
