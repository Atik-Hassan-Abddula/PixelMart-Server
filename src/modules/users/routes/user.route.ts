import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { getCurrentUserProfile } from "../controllers/user.controller.js";

const router = Router();

router.get("/me", betterAuthSessionMiddleware, getCurrentUserProfile);

export default router;
