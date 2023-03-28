import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const costController = container.cradle.costController;
//@ts-ignore
router.get("/", costController.costListingPage);
//@ts-ignore
router.get("/:country?", costController.costCountryListingPage);
//@ts-ignore
router.get("/:country", costController.costCountryListingPage);
//@ts-ignore
router.get("/:service_slug/:country/", costController.countryCostPage);
//@ts-ignore
router.get("/:service_slug/:country/:city", costController.cityCostPage);

export default router;
