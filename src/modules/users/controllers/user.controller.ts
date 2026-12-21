import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import { userRepository } from "../repositories/user.repository.js";
import { isStoredUserRole, normalizeUserRole } from "../types/roles.js";
import { isAssignableUserRole, updateUserRoleAsAdmin, updateUserStatusAsAdmin } from "../services/admin-user.service.js";

export const getCurrentUserProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const user = await userRepository.findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    if (!isStoredUserRole(user.role)) {
      return res.status(500).json({ success: false, message: "Internal Server Error" });
    }

    return sendResponse(res, 200, {
      success: true,
      message: "Profile retrieved successfully.",
      data: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: normalizeUserRole(user.role),
        status: user.status,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listUsersAdminController: RequestHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? "1") || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? "20") || 20));
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const roleParam = typeof req.query.role === "string" ? req.query.role.toUpperCase() : "";
    const statusParam = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "";

    const role = roleParam === "BUYER" || roleParam === "SELLER" || roleParam === "ADMIN" ? roleParam : undefined;
    const status = statusParam === "ACTIVE" || statusParam === "BLOCKED" ? statusParam : undefined;

    const { users, total } = await userRepository.listAdminUsers({
      ...(search ? { search } : {}),
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
      page,
      limit,
    });

    return sendResponse(res, 200, {
      success: true,
      message: "Users retrieved successfully.",
      data: {
        users: users.map((u) => ({
          id: String(u._id),
          name: u.name,
          email: u.email,
          role: normalizeUserRole(u.role),
          status: u.status,
          createdAt: u.createdAt,
        })),
        total,
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        pageSize: limit,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserStatusAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return sendResponse(res, 401, { success: false, message: "Authentication required.", data: null });
    }

    const id = String(req.params.id || "").trim();
    const status = typeof req.body?.status === "string" ? req.body.status.toUpperCase() : "";

    if (!mongoose.isValidObjectId(id)) {
      return sendResponse(res, 400, { success: false, message: "Invalid user id.", data: null });
    }
    if (status !== "ACTIVE" && status !== "BLOCKED") {
      return sendResponse(res, 400, { success: false, message: "Invalid status. Allowed: ACTIVE, BLOCKED", data: null });
    }

    const updated = await updateUserStatusAsAdmin({
      actorUserId: req.user.id,
      targetUserId: id,
      status,
      requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null,
    });

    return sendResponse(res, 200, {
      success: true,
      message: "User status updated successfully.",
      data: {
        id: String(updated._id),
        name: updated.name,
        email: updated.email,
        role: normalizeUserRole(updated.role),
        status: updated.status,
      },
    });
  } catch (error) {
    const statusCode = (error as { statusCode?: number } | null)?.statusCode;
    if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
      return sendResponse(res, statusCode, {
        success: false,
        message: error instanceof Error ? error.message : "Request failed.",
        data: null,
      });
    }
    next(error);
  }
};

export const updateUserRoleAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return sendResponse(res, 401, { success: false, message: "Authentication required.", data: null });
    }

    const id = String(req.params.id || "").trim();
    const role = typeof req.body?.role === "string" ? req.body.role.toUpperCase() : "";

    if (!mongoose.isValidObjectId(id)) {
      return sendResponse(res, 400, { success: false, message: "Invalid user id.", data: null });
    }
    if (!isAssignableUserRole(role)) {
      return sendResponse(res, 400, { success: false, message: "Invalid role. Allowed: BUYER, SELLER, ADMIN", data: null });
    }

    const updated = await updateUserRoleAsAdmin({
      actorUserId: req.user.id,
      targetUserId: id,
      role,
      requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null,
    });

    return sendResponse(res, 200, {
      success: true,
      message: "User role updated successfully.",
      data: {
        id: String(updated._id),
        name: updated.name,
        email: updated.email,
        role: normalizeUserRole(updated.role),
        status: updated.status,
      },
    });
  } catch (error) {
    const statusCode = (error as { statusCode?: number } | null)?.statusCode;
    if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
      return sendResponse(res, statusCode, {
        success: false,
        message: error instanceof Error ? error.message : "Request failed.",
        data: null,
      });
    }
    next(error);
  }
};
