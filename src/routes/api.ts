import { Router } from "express";
const router = Router({ mergeParams: true });
import doctor from "./doctor.route";
import facility from "./facility.route";
import facilityProfile from "./facilityProfile.route";
import doctorLisitng from "./doctorListing.route";
import blogPage from "./blogPage.route";
import patientStoryPage from "./patientStoryPage.route";
import costPage from "./costPage.route";
import patientStoryLisiting from "./patientStoryListing.route";
import costCategoryListing from "./costCategoryListing.route";
// import addLead from "./lead.route";
import blog from "./blog.route";
import leads from "./lead.route";
import search from "./search.route";

router.use("/doctor", doctor);
router.use("/doctors", doctorLisitng);
router.use("/hospitals", facility);
router.use("/clinics", facility);
router.use("/hospital", facilityProfile);
router.use("/clinic", facilityProfile);
router.use("/blog", blogPage);
router.use("/patient-story", patientStoryPage);
router.use("/cost", costPage);
router.use("/cost-list", costCategoryListing);
// router.use("/add-lead", addLead);
router.use("/patient-stories", patientStoryLisiting);

// router.use("/add-lead", addLead);
router.use("/blogs", blog);
router.use("/lead", leads);
router.use("/search", search);

export default router;
