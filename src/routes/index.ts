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

router.post("/webhook", (req, res) => {
  // const token = req.headers["x-verify-token"];

  // if (token !== verifyToken) {
  //   return res.sendStatus(403); // Forbidden if token does not match
  // }

  console.log(req, "post");
  //@ts-ignore
  res.send(req.query[`'hub.challenge'`]);
});

router.get("/webhook", (req, res) => {
  // const token = req.headers["x-verify-token"];

  // if (token !== verifyToken) {
  //   return res.sendStatus(403); // Forbidden if token does not match
  // }

  console.log(req, "get");
  //@ts-ignore
  res.send(req.query[`'hub.challenge'`]);
});

router.put("/webhook", (req, res) => {
  // const token = req.headers["x-verify-token"];

  // if (token !== verifyToken) {
  //   return res.sendStatus(403); // Forbidden if token does not match
  // }

  console.log(req, "put");
  //@ts-ignore
  res.send(req.query[`'hub.challenge'`]);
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
