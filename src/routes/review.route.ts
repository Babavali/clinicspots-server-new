import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const reviewController = container.cradle.reviewController;
//@ts-ignore
router.put("/:slug", reviewController.addReview);

//@ts-ignore
router.post("/generate-review/:slug", reviewController.generateReviewUsingGPT);

//@ts-ignore
router.put("/reply/:reviewId", reviewController.replyToReview);

export default router;
