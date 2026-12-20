import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { getPaymentAdminByIdController, listPaymentsAdminController } from "../controllers/admin-payment.controller.js";

const router = Router();
router.use(betterAuthSessionMiddleware, authorizeRoles("ADMIN"));
router.get("/", listPaymentsAdminController);
router.get("/:id", getPaymentAdminByIdController);
export default router;
