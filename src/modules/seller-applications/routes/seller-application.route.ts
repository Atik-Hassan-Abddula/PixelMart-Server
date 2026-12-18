import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { createSellerApplicationSchema } from "../validations/seller-application.validation.js";
import {
  approveSellerApplicationController,
  getMySellerApplicationController,
  listSellerApplicationsController,
  rejectSellerApplicationController,
  submitSellerApplicationController,
} from "../controllers/seller-application.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);

router.post(
  "/",
  authorizeRoles("BUYER"),
  validateRequest(createSellerApplicationSchema),
  submitSellerApplicationController
);

router.get("/me", getMySellerApplicationController);

router.get(
  "/",
  authorizeRoles("ADMIN"),
  listSellerApplicationsController
);

router.patch(
  "/:id/approve",
  authorizeRoles("ADMIN"),
  approveSellerApplicationController
);

router.patch(
  "/:id/reject",
  authorizeRoles("ADMIN"),
  rejectSellerApplicationController
);

export default router;
