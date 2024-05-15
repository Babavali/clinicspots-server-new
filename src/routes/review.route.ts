import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const reviewController = container.cradle.reviewController;
//@ts-ignore
router.post("/:slug", reviewController.addReview);

export default router;
