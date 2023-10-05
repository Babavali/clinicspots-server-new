import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const quesAnsController = container.cradle.quesAnsController;
//@ts-ignore
router.get("/:question_slug", quesAnsController.questionPage);
//@ts-ignore
router.put("/submit", quesAnsController.submitQuestionWithoutUser);

export default router;
