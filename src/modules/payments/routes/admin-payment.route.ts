import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { listPaymentsAdminController } from "../controllers/admin-payment.controller.js";

const router = Router();
router.use(betterAuthSessionMiddleware, authorizeRoles("ADMIN"));
router.get("/", listPaymentsAdminController);
export default router;
