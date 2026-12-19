import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { getSellerAnalyticsController } from "../controllers/seller-finance.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("SELLER"));

router.get("/", getSellerAnalyticsController);

export default router;
