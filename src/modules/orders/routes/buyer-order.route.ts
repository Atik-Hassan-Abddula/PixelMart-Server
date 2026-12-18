import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { downloadPurchasedProductController } from "../controllers/buyer-order-download.controller.js";
import { listMyOrdersController } from "../controllers/buyer-order.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("BUYER"));

router.get("/", listMyOrdersController);
router.get("/:orderId/products/:productId/download", downloadPurchasedProductController);

export default router;
