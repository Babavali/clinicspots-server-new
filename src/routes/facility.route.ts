import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const facilityController = container.cradle.facilityController;

router.get("/all-facilities", facilityController.getAllFacilities);
//@ts-ignore
router.get("/", facilityController.listing); // For India Listing
//@ts-ignore
router.get("/:city_state_or_country_or_category", facilityController.listing);
router.get(
  "/:category_or_city/:city_state_country_or_area?",
  //@ts-ignore
  facilityController.listing
);



export default router;
