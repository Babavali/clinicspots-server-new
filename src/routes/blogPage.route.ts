import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const blogController = container.cradle.blogController;

router.get("/list", blogController.blogListing);
router.get("/:blog_slug", blogController.blogPage);
export default router;
