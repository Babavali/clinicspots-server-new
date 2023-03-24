import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const costController = container.cradle.costController;
//@ts-ignore
router.get("/:service_slug/:country/:city", costController.cityCostPage);
//@ts-ignore
router.get("/:service_slug/:country/", costController.countryCostPage);
//@ts-ignore
router.get("/:country?", costController.costCountryListingPage);

export default router;
