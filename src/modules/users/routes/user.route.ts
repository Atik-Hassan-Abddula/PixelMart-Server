import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import { getCurrentUserProfile, listUsersAdminController, updateUserRoleAdminController, updateUserStatusAdminController } from "../controllers/user.controller.js";

const router = Router();

router.get("/me", betterAuthSessionMiddleware, getCurrentUserProfile);
router.get("/", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), listUsersAdminController);
router.patch("/:id/status", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), updateUserStatusAdminController);
router.patch("/:id/role", betterAuthSessionMiddleware, authorizeRoles("ADMIN"), updateUserRoleAdminController);

export default router;
