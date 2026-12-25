import { Router } from "express";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";
import {
  deleteMyNotificationController,
  getMyUnreadNotificationCountController,
  listMyNotificationsController,
  markAllMyNotificationsReadController,
  markMyNotificationReadController,
} from "../controllers/notification.controller.js";

const router = Router();

router.use(betterAuthSessionMiddleware);

router.get("/", listMyNotificationsController);
router.get("/unread-count", getMyUnreadNotificationCountController);
router.patch("/read-all", markAllMyNotificationsReadController);
router.patch("/:id/read", markMyNotificationReadController);
router.delete("/:id", deleteMyNotificationController);

export default router;
