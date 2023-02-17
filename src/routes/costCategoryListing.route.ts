import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const costController = container.cradle.costController;

router.get(
  "/:category/:country/:city?",
  costController.costCategoryListingPage
);

export default router;
