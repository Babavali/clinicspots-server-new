import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const searchController = container.cradle.searchController;

router.get(
  "/", //@ts-ignore
  searchController.search
);
//@ts-ignore
router.get("/services", searchController.searchServices);

export default router;
