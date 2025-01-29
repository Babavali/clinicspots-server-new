import { Router } from "express";
import { container } from "../loaders/container";
const router = Router();

const userController = container.cradle.userController;

//@ts-ignore
router.get("/:id", userController.getUserDetails);
//@ts-ignore
router.put("/:id", userController.editUserDetails);

export default router;
