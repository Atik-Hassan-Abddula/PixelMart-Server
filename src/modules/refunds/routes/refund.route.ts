import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import { authorizeRoles } from "../../../middlewares/authorize.js";
import {
  createRefundRequestController,
  listMyRefundsController,
} from "../controllers/refund.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);
router.use(authorizeRoles("BUYER"));

router.post("/", createRefundRequestController);
router.get("/me", listMyRefundsController);

export default router;
