import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const pressReleaseController = container.cradle.pressReleaseController;
//@ts-ignore

router.get("/", pressReleaseController.pressReleaseListing);
export default router;
