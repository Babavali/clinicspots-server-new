import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const facilityController = container.cradle.facilityController;

//@ts-ignore
router.get("/:facility_slug", facilityController.profile);
router.get(
  "/:facility_slug/doctors/:category?",
//@ts-ignore
  facilityController.facilityDoctorsListing
);

router.post("/:facility_slug/rating", facilityController.addRating);

export default router;
