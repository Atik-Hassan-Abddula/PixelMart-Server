
import { Router } from "express";
import { sendResponse } from "../utils/api-response.js";
import authRoutes from "../modules/auth/routes/auth.route.js";
import userRoutes from "../modules/users/routes/user.route.js";
import sellerApplicationRoutes from "../modules/seller-applications/routes/seller-application.route.js";

const router = Router();
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/seller-applications", sellerApplicationRoutes);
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
