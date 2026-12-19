import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { createCheckoutSchema } from "../validations/payment.validation.js";
import {
  createCheckoutSessionController,
  getCheckoutSessionVerificationController,
} from "../controllers/payment.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("BUYER"));

router.post(
  "/checkout",
  validateRequest(createCheckoutSchema),
  createCheckoutSessionController
);

router.get("/checkout/session", getCheckoutSessionVerificationController);

export default router;
