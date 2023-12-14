import { Router } from "express";
import { container } from "../loaders/container";
// import validateAddLeadDataMiddleware from "../middlewares/validateAddLead.middleware";
import validateAddDoctorPartnerContactUsLeadDataMiddleware from "../middlewares/validateAddDoctorPartnerContactUsLeadDataMiddleware.middleware";

const router = Router();

const leadController = container.cradle.leadController;

router.post(
  "/add-lead",
  // validateAddLeadDataMiddleware,
  //@ts-ignore
  leadController.addLead
);

router.post(
  "/doctor-lead",
  validateAddDoctorPartnerContactUsLeadDataMiddleware,
  //@ts-ignore
  leadController.addDoctorLead
);
router.post(
  "/partner-lead",
  validateAddDoctorPartnerContactUsLeadDataMiddleware,
  //@ts-ignore
  leadController.addPartnerLead
);
router.post(
  "/contact-us",
  validateAddDoctorPartnerContactUsLeadDataMiddleware,
  //@ts-ignore
  leadController.addContactUsLead
);

export default router;
