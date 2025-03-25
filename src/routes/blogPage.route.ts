import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const blogController = container.cradle.blogController;

// Handle specific blog redirect
router.get("/15-best-neurosurgeons-in-the-world-updated-2022", (_, res) => {
  return res.redirect(301, "/blog/best-neurosurgeons-in-the-world");
});

//@ts-ignore
router.get("/:blog_slug", blogController.blogPage);
export default router;
