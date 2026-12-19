import express, { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { DEFAULT_UPLOAD_VALIDATION_OPTIONS } from "../../../services/storage/upload-validation.config.js";
import {
  uploadSellerDigitalFileController,
  uploadSellerPreviewController,
  uploadSellerThumbnailController,
} from "../controllers/seller-product-upload.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("SELLER"));

const { maxFileSizeBytes } = DEFAULT_UPLOAD_VALIDATION_OPTIONS;

router.post(
  "/thumbnail",
  express.raw({ type: () => true, limit: maxFileSizeBytes.thumbnail }),
  uploadSellerThumbnailController,
);

router.post(
  "/preview",
  express.raw({ type: () => true, limit: maxFileSizeBytes.preview }),
  uploadSellerPreviewController,
);

router.post(
  "/digital",
  express.raw({ type: () => true, limit: maxFileSizeBytes.digitalFile }),
  uploadSellerDigitalFileController,
);

export default router;
