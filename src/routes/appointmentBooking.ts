import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const utilityController = container.cradle.utilityController;
//@ts-ignore
router.get(
  "/doctor/:doctorSlug/:facilityId",
  //@ts-ignore
  utilityController.getDoctorDetails
);
//@ts-ignore
router.post("/", utilityController.bookAppointment);

export default router;
