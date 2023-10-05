import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const clinicController = container.cradle.clinicController;

//@ts-ignore
router.get("/:facility_slug", clinicController.profile);
router.get(
  "/:facility_slug/doctors/:category?",
  //@ts-ignore
  clinicController.facilityDoctorsListing
);
//@ts-ignore
router.get("/:facility_slug/reviews", clinicController.getReviews);
//@ts-ignore
router.post("/:facility_slug/review", clinicController.addReview);

export default router;
