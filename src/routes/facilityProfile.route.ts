import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const facilityController = container.cradle.facilityController;

router.get("/:facility_slug", facilityController.profile);
router.post("/:facility_slug/review", facilityController.addReview);

export default router;
