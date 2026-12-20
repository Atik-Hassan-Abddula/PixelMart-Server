import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import {
  adminDeleteReviewController,
  createReviewController,
  deleteMyReviewController,
  listAdminReviewsController,
  listMyReviewsController,
  listProductReviewsController,
  listSellerReviewsController,
  setReviewVisibilityController,
  updateMyReviewController,
} from "../controllers/review.controller.js";

const router = Router();

// Public: visible reviews for an approved product
router.get("/product/:productId", listProductReviewsController);

// Buyer
router.post("/product/:productId", betterAuthSessionMiddleware, authorizeRoles("BUYER"), createReviewController);
router.get("/me", betterAuthSessionMiddleware, authorizeRoles("BUYER"), listMyReviewsController);
router.patch("/:id", betterAuthSessionMiddleware, authorizeRoles("BUYER"), updateMyReviewController);
router.delete("/:id", betterAuthSessionMiddleware, authorizeRoles("BUYER"), deleteMyReviewController);

// Seller (read-only, own products)
router.get("/seller", betterAuthSessionMiddleware, authorizeRoles("SELLER"), listSellerReviewsController);

// Admin moderation
router.get("/admin", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), listAdminReviewsController);
router.patch("/:id/visibility", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), setReviewVisibilityController);
router.delete("/admin/:id", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), adminDeleteReviewController);

export default router;
