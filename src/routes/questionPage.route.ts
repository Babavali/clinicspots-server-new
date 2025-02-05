import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const quesAnsController = container.cradle.quesAnsController;
//@ts-ignore
router.get("/", quesAnsController.questionListing); 
//@ts-ignore
router.get("/:question_slug", quesAnsController.questionPage);
//@ts-ignore
router.put("/submit", quesAnsController.submitQuestion);
//@ts-ignore
router.get("/view-count/:id", quesAnsController.questionViewCount);

export default router;
