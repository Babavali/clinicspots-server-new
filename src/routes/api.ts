import { Router } from "express";
const router = Router({ mergeParams: true });
import doctor from "./doctor.route";
import facility from "./facility.route";
import facilityProfile from "./facilityProfile.route";

router.use("/doctor", doctor);
router.use("/hospitals", facility);
// router.use("/clinics", facility);
router.use("/hospital", facilityProfile);
router.use("/clinic", facilityProfile);
export default router;
