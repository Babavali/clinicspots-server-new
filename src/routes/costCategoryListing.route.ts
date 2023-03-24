import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const costController = container.cradle.costController;
//@ts-ignore
router.get("/:category/:country", costController.costCategoryListingPage);
//TODO(Use this route when we enable the city routes for cost pages and then copy paste the service and repo of above route.)
// router.get(
//   "/:category/:country/:area",
//   costController.costCategoryListingPage
// );

export default router;
