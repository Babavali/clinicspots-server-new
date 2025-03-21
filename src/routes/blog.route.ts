import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const blogController = container.cradle.blogController;
//@ts-ignore
router.get("/", blogController.blogListing);

//@ts-ignore
router.get("/rss", blogController.blogRss);

//@ts-ignore
router.get("/category/:category_slug", blogController.getBlogsByCategory);

export default router;
