import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;
const internalLinkingController = container.cradle.internalLinkingController;

router.get("/get-doctor-by-phone", docController.getDoctorByPhone);
router.get("/get-doctor-by-email", docController.getDoctorByEmail);

//@ts-ignore
router.get("/:doctor_slug/questions", docController.getDoctorAnswers);
//@ts-ignore
router.post("/:doctor_slug/review", docController.addReview);
//@ts-ignore
router.get("/:doctor_slug/reviews", docController.getReviews);
//@ts-ignore
router.get("/:doctor_slug/blogs", docController.getReviewedBlogs);

router.get("/get-leads", docController.getDoctorLeads);
//@ts-ignore
router.get("/:doctor_slug", docController.getDoctorBySlug); // For India Listing

//@ts-ignore
router.get("/get-custom-doctor-details/:id", docController.getCustomDoctorDetails);

router.get(
  "/internal-linkings/:doctor_slug",
  //@ts-ignore
  internalLinkingController.getDoctorInternalLinkings
);

// Routes unrelated to doctor_slug
router.get("/doctor-analytics/:key", docController.getDoctorAnalytics);
router.get("/doctor-analytics-by-id/:id", docController.getDoctorAnalyticsById);

router.get("/lead-distribution/:key", docController.getDoctorLeadDistribution);

router.post("/doctor-activity", docController.getDoctorActivity);

router.get("/iframe/:key", docController.getIframe);

router.get("/:doctor_id/slugs", docController.getDoctorSlugs);

export default router;
