import { Router } from "express";
const router = Router({ mergeParams: true });
import doctor from "./doctor.route";
import facility from "./facility.route";
import facilityProfile from "./facilityProfile.route";
import blogPage from "./blogPage.route";
import addLead from "./lead.route";
import blog from "./blog.route";
import leads from "./lead.route";
import search from "./search.route";

router.use("/doctor", doctor);
router.use("/doctors", doctor);
router.use("/hospitals", facility);
router.use("/clinics", facility);
router.use("/hospital", facilityProfile);
router.use("/clinic", facilityProfile);
router.use("/blog", blogPage);
router.use("/blogs", blog);
router.use("/add-lead", addLead);
router.use("/lead", leads);
router.use("/search", search);

export default router;
