
import { Router } from "express";
import { registerController, loginController, getMeController } from "../controllers/auth.controller.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { authMiddleware } from "../../../middlewares/auth.js";
import { registerSchema, loginSchema } from "../validations/auth.validation.js";

const router = Router();

router.post(
  "/register",
  validateRequest(registerSchema),
  registerController
);

router.post(
  "/login",
  validateRequest(loginSchema),
  loginController
);

router.get(
  "/me",
  authMiddleware,
  getMeController
);

export default router;
