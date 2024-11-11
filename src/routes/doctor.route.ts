import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;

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

// Routes unrelated to doctor_slug
router.get("/doctor-analytics/:key", docController.getDoctorAnalytics);

router.get("/lead-distribution/:key", docController.getDoctorLeadDistribution);

router.post("/doctor-activity", docController.getDoctorActivity);

//@ts-ignore
router.get("/:id/listing-pages", docController.searchListingPages);

export default router;
