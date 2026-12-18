import { Router } from "express";
import {
  getPublicProductByIdController,
  getPublicProductPreviewController,
  getPublicProductThumbnailController,
  listPublicProductsController,
} from "../controllers/public-product.controller.js";

const router = Router();

router.get("/", listPublicProductsController);
router.get("/:id", getPublicProductByIdController);
router.get("/:id/thumbnail", getPublicProductThumbnailController);
router.get("/:id/previews/:index", getPublicProductPreviewController);

export default router;
