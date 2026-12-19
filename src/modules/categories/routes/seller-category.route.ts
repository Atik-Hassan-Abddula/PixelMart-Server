import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { listActiveCategoriesForSellerController } from "../controllers/seller-category.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("SELLER"));

router.get("/", listActiveCategoriesForSellerController);

export default router;
