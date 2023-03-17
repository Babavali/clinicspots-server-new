import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const patientStoryController = container.cradle.patientStoryController;
//@ts-ignore
router.get("/", patientStoryController.patientStoryListing);

export default router;
