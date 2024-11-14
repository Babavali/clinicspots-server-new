import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const analyticsController = container.cradle.analyticsController;

//@ts-ignore
router.get("/facility/:key", analyticsController.getFacilityAnalytics);

router.get("/doctor/:key", analyticsController.getDoctorAnalytics);

router.get("/organization/:key", analyticsController.getOrganizationAnalytics);

export default router;
