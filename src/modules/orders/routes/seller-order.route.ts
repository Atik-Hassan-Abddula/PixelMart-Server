import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { listSellerOrdersController } from "../controllers/seller-order.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("SELLER"));

router.get("/", listSellerOrdersController);

export default router;
