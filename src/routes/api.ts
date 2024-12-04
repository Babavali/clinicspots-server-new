import { Router, Request, Response } from "express";
const router = Router({ mergeParams: true });
import doctorProfile from "./doctor.route";
import facilityListing from "./facility.route";
import hospitalProfile from "./hospitalProfile.route";
import clinicProfile from "./clinicProfile.route";
import doctorLisitng from "./doctorListing.route";
import blogPage from "./blogPage.route";
import patientStoryPage from "./patientStoryPage.route";
import costPage from "./costPage.route";
import patientStoryLisiting from "./patientStoryListing.route";
import costCategoryListing from "./costCategoryListing.route";
import questionListing from "./questionListing.route";
import blogListing from "./blog.route";
import leads from "./lead.route";
import search from "./search.route";
import questionPage from "./questionPage.route";
import homePage from "./homePage.route";
import pressRelease from "./pressRelease.route";
import utility from "./utility.route";
import authentication from "./auth.route";
import analytics from "./analytics.route";
import reviewMicroService from "./review.route";
import appointmentBooking from "./appointmentBooking";
import { createProxyMiddleware } from "http-proxy-middleware";
import config from "../config";

const elasticsearchMicroserviceURL = config.elastic_search.url;

// Proxy middleware for forwarding requests
const proxyToElasticsearch = createProxyMiddleware({
  target: elasticsearchMicroserviceURL,
  changeOrigin: true,
  pathRewrite: (path) => path.replace(/^\/elastic-search/, ""),
  on: {
    proxyReq: (proxyReq, req: Request, _res: Response) => {
      if (req.body) {
        const bodyData = JSON.stringify(req.body);
        proxyReq.setHeader("Content-Type", "application/json");
        proxyReq.setHeader("Content-Length", Buffer.byteLength(bodyData));
        proxyReq.write(bodyData);
        proxyReq.end();
      }
    },
  },
});

router.use("/analytics", analytics);
router.use("/blog", blogPage);
router.use("/blogs", blogListing);
router.use("/clinic", clinicProfile);
router.use("/clinics", facilityListing);
router.use("/cost", costPage);
router.use("/cost-list", costCategoryListing);
router.use("/doctor", doctorProfile);
router.use("/doctors", doctorLisitng);
router.use("/elastic-search", proxyToElasticsearch);
router.use("/home", homePage);
router.use("/hospital", hospitalProfile);
router.use("/hospitals", facilityListing);
router.use("/lead", leads);
router.use("/patient-story", patientStoryPage);
router.use("/patient-stories", patientStoryLisiting);
router.use("/press-release", pressRelease);
router.use("/question", questionPage);
router.use("/questions", questionListing);
router.use("/review", reviewMicroService);
router.use("/search", search);
router.use("/utilities", utility);
router.use("/auth", authentication);
router.use("/book-appointment", appointmentBooking);

export default router;
