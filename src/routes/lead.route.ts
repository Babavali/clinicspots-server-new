import { Router } from "express";
import { container } from "../loaders/container";
import validateAddLeadDataMiddleware from "../middlewares/validateAddLead.middleware";

const router = Router();

const leadController = container.cradle.leadController;

router.post("/", validateAddLeadDataMiddleware, leadController.addLead);
// router.post("/", leadController.addLead);

export default router;
