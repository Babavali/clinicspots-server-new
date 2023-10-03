import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const hospitalController = container.cradle.hospitalController;

//@ts-ignore
router.get("/:facility_slug", hospitalController.profile);
router.get(
  "/:facility_slug/doctors/:category?",
  //@ts-ignore
  hospitalController.facilityDoctorsListing
);

//@ts-ignore
router.get("/:facility_slug/reviews", hospitalController.getReviews);

//@ts-ignore
router.post("/:facility_slug/review", hospitalController.addReview);

export default router;
