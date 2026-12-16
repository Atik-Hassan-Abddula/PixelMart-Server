
import { Router } from "express";
import { registerController } from "../controllers/auth.controller.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { registerSchema } from "../validations/auth.validation.js";

const router = Router();

router.post(
  "/register",
  validateRequest(registerSchema),
  registerController
);

export default router;
