import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { createSellerVerificationSchema } from "../validations/seller-verification.validation.js";
import {
  getMySellerVerificationController,
  submitSellerVerificationController,
} from "../controllers/seller-verification.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);

router.post("/", authorizeRoles("SELLER"), validateRequest(createSellerVerificationSchema), submitSellerVerificationController);
router.get("/me", authorizeRoles("SELLER"), getMySellerVerificationController);

export default router;
