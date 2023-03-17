import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const patientStoryController = container.cradle.patientStoryController;
//@ts-ignore
router.get("/:patient_story_slug", patientStoryController.patientStoryPage);

export default router;
