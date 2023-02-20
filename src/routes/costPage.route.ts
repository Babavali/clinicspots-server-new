import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const costController = container.cradle.costController;

router.get("/:service_slug/:country/:city", costController.cityCostPage);
router.get("/:service_slug/:country/", costController.countryCostPage);
router.get("/:country", costController.costCountryListingPage);
router.get("/", costController.costListingPage);

export default router;
