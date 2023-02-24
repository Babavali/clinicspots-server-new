import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const facilityController = container.cradle.facilityController;

router.get("/:facility_slug", facilityController.profile);
router.get(
  "/:facility_slug/doctors/:category?",
  facilityController.facilityDoctorsListing
);

router.post("/:facility_slug/rating", facilityController.addRating);

export default router;
