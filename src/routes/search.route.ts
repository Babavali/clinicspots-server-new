import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const searchController = container.cradle.searchController;

router.get("/", searchController.search);

export default router;
