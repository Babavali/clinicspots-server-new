import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const blogController = container.cradle.blogController;

// Handle specific blog redirect - this route is already under /blog path
// router.get("/15-best-neurosurgeons-in-the-world-updated-2022", (req, res) => {
//   // Get the protocol and host from the request
//   const protocol = req.protocol;
//   const host = req.get('host');
//   return res.redirect(301, `${protocol}://${host}/blog/best-neurosurgeons-in-the-world`);
// });

//@ts-ignore
router.get("/:blog_slug", blogController.blogPage);
export default router;
