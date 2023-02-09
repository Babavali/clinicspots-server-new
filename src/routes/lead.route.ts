import { Router } from "express";
import { container } from "../loaders/container";
import validateAddLeadDataMiddleware from "../middlewares/validateAddLead.middleware";
import validateAddDoctorLeadDataMiddlewareMiddleware from "../middlewares/validateAddDoctorLeadDataMiddleware.middleware";

const router = Router();

const leadController = container.cradle.leadController;

router.post("/add-lead", validateAddLeadDataMiddleware, leadController.addLead);
router.post(
  "/doctor-lead",
  validateAddDoctorLeadDataMiddlewareMiddleware,
  leadController.addDoctorLead
);
router.post(
  "/partner-lead",
  validateAddDoctorLeadDataMiddlewareMiddleware,
  leadController.addPartnerLead
);
router.post(
  "/contact-us",
  validateAddDoctorLeadDataMiddlewareMiddleware,
  leadController.addContactUsLead
);

// router.post("/", leadController.addLead);

export default router;
