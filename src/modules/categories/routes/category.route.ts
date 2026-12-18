import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { validateRequest } from "../../../middlewares/validate-request.js";
import {
  createCategorySchema,
  updateCategorySchema,
} from "../validations/category.validation.js";
import {
  createCategoryController,
  deactivateCategoryController,
  listCategoriesController,
  updateCategoryController,
} from "../controllers/category.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("ADMIN"));

router.post("/", validateRequest(createCategorySchema), createCategoryController);
router.get("/", listCategoriesController);
router.patch(
  "/:id",
  validateRequest(updateCategorySchema),
  updateCategoryController
);
router.patch("/:id/deactivate", deactivateCategoryController);

export default router;
