import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const utilityController = container.cradle.utilityController;

//@ts-ignore
router.post("/add-click", utilityController.addClick);
//@ts-ignore
router.post("/gpt", utilityController.gpt);

export default router;
