import { Router, Request, Response, NextFunction } from "express";
import { container } from "../loaders/container";
import dotenv from "dotenv";

dotenv.config();
const router = Router();


const utilityController = container.cradle.utilityController;
const doctorController = container.cradle.doctorController;

const VALID_API_KEYS = [process.env.WHATSAPP_CUSTOM_API_KEY];

const validateApiKey = (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.headers["x-api-key"] as string;
  if (!apiKey || !VALID_API_KEYS.includes(apiKey)) {
    return res.status(403).json({ success: false, message: "Unauthorized: Invalid API Key" });
  }
  next();
};



//@ts-ignore
router.post("/add-click", utilityController.addClick);
//@ts-ignore
router.get("/get-location", utilityController.getLocationFromCoordinates);
//@ts-ignore
router.post("/send-message", utilityController.sendWhatsappTemplateMessage);
//@ts-ignore
router.post("/send-email", utilityController.sendEmail);
//@ts-ignore
router.post("/send-custom-message", validateApiKey, utilityController.sendCustomWhatsappMessage);
// router.post("/send-custom-message", utilityController.sendCustomWhatsappMessage);
//@ts-ignore
router.get("/get-facility-leads", utilityController.getFacilityLeads);
//@ts-ignore
router.get("/get-doctor-leads", utilityController.getDoctorLeads);
//@ts-ignore
router.post("/generate-answer", utilityController.generateAnswer);
//@ts-ignore
router.post("/vote-answer/:answerId", utilityController.voteAnswer);
router.get(
  "/lead-distribution/:key",
  //@ts-ignore
  utilityController.getFacilityLeadDistribution
);
router.get(
  "/organization-lead-distribution/:key",
  //@ts-ignore
  utilityController.getOrganizationLeadDistribution
);
//@ts-ignore
router.get("/all-pages-urls", utilityController.getAllPagesUrls);
//@ts-ignore
router.post("/translate", utilityController.translate);
//@ts-ignore
router.patch("/verify-user", utilityController.verifyUser);
// router.post("/book-appointment", utilityController.bookAppointment);
//@ts-ignore
router.post("/review-change", utilityController.reviewChangeChatgpt);
//@ts-ignore
router.get("/categories/services", utilityController.getAllCategoriesServices);
router.get(
  "/categories/specializations",
  //@ts-ignore
  utilityController.getAllCategoriesSpecializations
);
//@ts-ignore
router.get("/book-appointment-page", doctorController.getBookAppointmentPage);

router.get(
  "/organization-facilities/:key",
  //@ts-ignore
  utilityController.getOrganizationFacilities
);
router.get(
  "/organization-doctors/:id",
  //@ts-ignore
  utilityController.getDoctorVisitsByFacilityId
);
router.get(
  "/categories",
  //@ts-ignore
  utilityController.getAllCategories
);
router.get(
  "/specialization/:slug",
  //@ts-ignore
  utilityController.getSpecializationHubPage
);

export default router;
