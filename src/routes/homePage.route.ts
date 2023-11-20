import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const homePageController = container.cradle.homeController;

//@ts-ignore
router.get("/", homePageController.homePage);
export default router;
