import express, { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { DEFAULT_UPLOAD_VALIDATION_OPTIONS } from "../../../services/storage/upload-validation.config.js";
import {
  getCurrentUserProfile,
  getUserAvatarController,
  listUsersAdminController,
  removeMyAvatarController,
  updateCurrentUserProfile,
  updateUserRoleAdminController,
  updateUserStatusAdminController,
  uploadMyAvatarController,
} from "../controllers/user.controller.js";

const router = Router();

router.get("/me", betterAuthSessionMiddleware, getCurrentUserProfile);
router.patch("/me", betterAuthSessionMiddleware, updateCurrentUserProfile);
router.post(
  "/me/avatar",
  betterAuthSessionMiddleware,
  express.raw({ type: () => true, limit: DEFAULT_UPLOAD_VALIDATION_OPTIONS.maxFileSizeBytes.profileImage }),
  uploadMyAvatarController,
);
router.delete("/me/avatar", betterAuthSessionMiddleware, removeMyAvatarController);

router.get("/", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), listUsersAdminController);
router.patch("/:id/status", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), updateUserStatusAdminController);
router.patch("/:id/role", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), updateUserRoleAdminController);

// Public avatar read (used by <img> tags). Returns only image bytes.
router.get("/:id/avatar", getUserAvatarController);

export default router;
