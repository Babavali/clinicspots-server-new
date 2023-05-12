import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const quesAnsController = container.cradle.quesAnsController;
//@ts-ignore
router.get("/", quesAnsController.questionListing);

export default router;
