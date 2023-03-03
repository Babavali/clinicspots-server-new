import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const docController = container.cradle.doctorController;

router.get(
  "/:specialization_or_service/:country_or_city",
  //@ts-ignore
  docController.listing
);

router.get(
  "/:specialization_or_service/:country_or_city/:area",
  //@ts-ignore
  docController.listing
);

export default router;
