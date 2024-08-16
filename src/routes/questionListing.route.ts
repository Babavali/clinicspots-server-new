import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const quesAnsController = container.cradle.quesAnsController;
//@ts-ignore
router.get("/doctor", quesAnsController.getQuestionsForDoctor);
//@ts-ignore
router.get("/save", quesAnsController.getSavedQuestions);
//@ts-ignore
router.get("/", quesAnsController.questionListing);
//@ts-ignore
router.get("/:category_slug", quesAnsController.questionListing);

export default router;
