import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import {
  deleteMyNotification,
  getMyUnreadNotificationCount,
  listMyNotifications,
  markAllMyNotificationsAsRead,
  markMyNotificationAsRead,
} from "../services/notification.service.js";
import { notificationIdParamSchema, notificationListQuerySchema } from "../validations/notification.validation.js";

export const listMyNotificationsController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const parsed = notificationListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid query parameters.", errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })) });
    }
    const result = await listMyNotifications(req.user.id, { page: parsed.data.page, limit: parsed.data.limit });
    return sendResponse(res, 200, {
      success: true,
      message: "Notifications retrieved successfully.",
      data: result,
    });
  } catch (error) { next(error); }
};

export const getMyUnreadNotificationCountController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const result = await getMyUnreadNotificationCount(req.user.id);
    return sendResponse(res, 200, { success: true, message: "Unread notification count retrieved successfully.", data: result });
  } catch (error) { next(error); }
};

export const markMyNotificationReadController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const parsed = notificationIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid notification ID." });
    }
    const notificationId = parsed.data.id;
    const notification = await markMyNotificationAsRead(notificationId, req.user.id);
    return sendResponse(res, 200, { success: true, message: "Notification marked as read.", data: notification });
  } catch (error) { next(error); }
};

export const markAllMyNotificationsReadController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const result = await markAllMyNotificationsAsRead(req.user.id);
    return sendResponse(res, 200, { success: true, message: "All notifications marked as read.", data: result });
  } catch (error) { next(error); }
};

export const deleteMyNotificationController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const parsed = notificationIdParamSchema.safeParse(req.params);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid notification ID." });
    }
    const result = await deleteMyNotification(parsed.data.id, req.user.id);
    return sendResponse(res, 200, { success: true, message: "Notification deleted.", data: result });
  } catch (error) { next(error); }
};
