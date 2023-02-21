import { Router } from "express";
const router = Router({ mergeParams: true });
import doctor from "./doctor.route";
import facility from "./facility.route";
import facilityProfile from "./facilityProfile.route";
import blogPage from "./blogPage.route";
import leads from "./lead.route";
// import addLead from "./lead.route";

router.use("/doctor", doctor);
router.use("/hospitals", facility);
router.use("/clinics", facility);
router.use("/hospital", facilityProfile);
router.use("/clinic", facilityProfile);
router.use("/blog", blogPage);
router.use("/lead", leads);
// router.use("/add-lead", addLead);
export default router;
