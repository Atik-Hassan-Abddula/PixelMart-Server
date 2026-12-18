import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { getAdminDashboardController, getBuyerDashboardController, getSellerDashboardController } from "../controllers/dashboard.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);

router.get("/admin", authorizeRoles("ADMIN"), getAdminDashboardController);
router.get("/seller", authorizeRoles("SELLER"), getSellerDashboardController);
router.get("/buyer", authorizeRoles("BUYER"), getBuyerDashboardController);

export default router;
