import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import { rejectProductSchema } from "../validations/admin-product.validation.js";
import {
  approveAdminProductController,
  archiveAdminProductController,
  getAdminProductByIdController,
  listAdminProductsController,
  rejectAdminProductController,
} from "../controllers/admin-product.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("ADMIN"));

router.get("/", listAdminProductsController);
router.get("/:id", getAdminProductByIdController);
router.patch("/:id/approve", approveAdminProductController);
router.patch(
  "/:id/reject",
  validateRequest(rejectProductSchema),
  rejectAdminProductController
);
router.patch("/:id/archive", archiveAdminProductController);

export default router;
