import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { rejectSellerVerificationSchema } from "../validations/seller-verification.validation.js";
import {
  approveSellerVerificationAdminController,
  getSellerVerificationAdminController,
  listSellerVerificationsAdminController,
  rejectSellerVerificationAdminController,
} from "../controllers/admin-seller-verification.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware, authorizeRoles("ADMIN"));

router.get("/", listSellerVerificationsAdminController);
router.get("/:id", getSellerVerificationAdminController);
router.patch("/:id/approve", approveSellerVerificationAdminController);
router.patch("/:id/reject", validateRequest(rejectSellerVerificationSchema), rejectSellerVerificationAdminController);

export default router;
