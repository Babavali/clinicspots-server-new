import { Router } from "express";
const router = Router();
import config from "../config";
import abortOrRedirectPageIfNeededMiddleware from "../middlewares/abortOrRedirectPageIfNeeded.middleware";
import attachPageMiddleware from "../middlewares/attachPage.middleware";
import { container } from "../loaders/container";
import api from "./api";

const docController = container.cradle.doctorController;
/**
 * API routes
 */

const verifyToken =
  "cbreuifjn-crefref43-435335-3r333erf2-ew322r4-f3e-wde32rf4-e-4r33f3e";
router.post("/webhook", (req, res) => {
  const token = req.headers["x-verify-token"];

  if (token !== verifyToken) {
    return res.sendStatus(403); // Forbidden if token does not match
  }

  console.log(req.body);
  res.sendStatus(200);
});

router.get("/webhook", (req, res) => {
  const token = req.headers["x-verify-token"];

  if (token !== verifyToken) {
    return res.sendStatus(403); // Forbidden if token does not match
  }

  console.log(req.body);
  res.sendStatus(200);
});

router.put("/webhook", (req, res) => {
  const token = req.headers["x-verify-token"];

  if (token !== verifyToken) {
    return res.sendStatus(403); // Forbidden if token does not match
  }

  console.log(req.body);
  res.sendStatus(200);
});

router.get("/healthcheck", (_req, res) => {
  return res.sendStatus(200);
});

/** Mobile APP Routes */
router.get("/api/doctor/listing/area", docController.getAreaDoctorIds);
router.get("/api/doctor/listing/pages", docController.getListingPages);

/** Website Routes */
router.use(
  config.api.prefix,
  attachPageMiddleware,
  //@ts-ignore
  abortOrRedirectPageIfNeededMiddleware,
  api
);

export default router;
