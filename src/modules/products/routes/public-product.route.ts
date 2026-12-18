import { Router } from "express";
import {
  getPublicProductByIdController,
  listPublicProductsController,
} from "../controllers/public-product.controller.js";

const router = Router();

router.get("/", listPublicProductsController);
router.get("/:id", getPublicProductByIdController);

export default router;
