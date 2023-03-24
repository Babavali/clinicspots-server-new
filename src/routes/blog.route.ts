import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const blogController = container.cradle.blogController;
//@ts-ignore

router.get("/:blog_slug", blogController.blogPage);

//@ts-ignore

router.get("/", blogController.blogListing);
export default router;
