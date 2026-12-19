import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import {
  createProductSchema,
  updateProductSchema,
} from "../validations/product.validation.js";
import {
  archiveSellerProductController,
  createSellerProductController,
  deleteSellerProductController,
  getSellerProductController,
  listSellerProductsController,
  updateSellerProductController,
} from "../controllers/seller-product.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("SELLER"));

router.post("/", validateRequest(createProductSchema), createSellerProductController);
router.get("/", listSellerProductsController);
router.get("/:id", getSellerProductController);
router.patch(
  "/:id",
  validateRequest(updateProductSchema),
  updateSellerProductController
);
router.patch("/:id/archive", archiveSellerProductController);
router.delete("/:id", deleteSellerProductController);

export default router;
