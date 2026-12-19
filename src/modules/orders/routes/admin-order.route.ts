import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { listOrdersAdminController } from "../controllers/admin-order.controller.js";

const router = Router();
router.use(betterAuthSessionMiddleware, authorizeRoles("ADMIN"));
router.get("/", listOrdersAdminController);
export default router;
