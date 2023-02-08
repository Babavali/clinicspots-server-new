import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const costController = container.cradle.costController;
// console.log("in rpouter");

router.get("/:cost_slug/india/mumbai", costController.costPage);

export default router;
