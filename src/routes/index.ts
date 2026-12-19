
import { Router } from "express";
import { sendResponse } from "../utils/api-response.js";
import authRoutes from "../modules/auth/routes/auth.route.js";
import userRoutes from "../modules/users/routes/user.route.js";
import sellerApplicationRoutes from "../modules/seller-applications/routes/seller-application.route.js";
import categoryRoutes from "../modules/categories/routes/category.route.js";
import sellerProductRoutes from "../modules/products/routes/seller-product.route.js";
import adminProductRoutes from "../modules/products/routes/admin-product.route.js";
import publicProductRoutes from "../modules/products/routes/public-product.route.js";
import paymentRoutes from "../modules/payments/routes/payment.route.js";
import buyerOrderRoutes from "../modules/orders/routes/buyer-order.route.js";
import adminOrderRoutes from "../modules/orders/routes/admin-order.route.js";
import reviewRoutes from "../modules/reviews/routes/review.route.js";
import dashboardRoutes from "../modules/dashboard/routes/dashboard.route.js";
import publicHomeRoutes from "../modules/public-home/routes/public-home.route.js";
import adminPaymentRoutes from "../modules/payments/routes/admin-payment.route.js";

const router = Router();
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/seller-applications", sellerApplicationRoutes);
router.use("/categories", categoryRoutes);
router.use("/seller/products", sellerProductRoutes);
router.use("/admin/products", adminProductRoutes);
router.use("/products", publicProductRoutes);
router.use("/payments", paymentRoutes);
router.use("/admin/payments", adminPaymentRoutes);
router.use("/buyer/orders", buyerOrderRoutes);
router.use("/admin/orders", adminOrderRoutes);
router.use("/reviews", reviewRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/public", publicHomeRoutes);
router.get("/health", (_req, res) => {
  return sendResponse(res, 200, {
    success: true,
    message: "PixelMart API is running successfully.",
    data: {
      status: "healthy",
      service: "PixelMart Server",
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
