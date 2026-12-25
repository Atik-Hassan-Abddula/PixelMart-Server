import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import {
  approveRefundAdminController,
  listAdminRefundsController,
  processRefundAdminController,
  rejectRefundAdminController,
} from "../controllers/refund.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware, authorizeRoles("ADMIN"));

router.get("/", listAdminRefundsController);
router.patch("/:id/approve", approveRefundAdminController);
router.patch("/:id/reject", rejectRefundAdminController);
router.patch("/:id/process", processRefundAdminController);

export default router;
