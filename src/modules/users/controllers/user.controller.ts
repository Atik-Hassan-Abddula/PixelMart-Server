import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { userRepository } from "../repositories/user.repository.js";
import { isStoredUserRole, normalizeUserRole } from "../types/roles.js";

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
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const role = typeof req.query.role === "string" && req.query.role ? req.query.role : undefined;
    const status = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined;
    const { users, total } = await userRepository.findAdminPaginated({ page, limit, search, role, status });
    return sendResponse(res, 200, {
      success: true,
      message: "Users retrieved successfully.",
      data: {
        users: users.map((u: any) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt ?? null })),
        total,
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        pageSize: limit,
      },
    });
  } catch (error) { next(error); }
};

export const updateUserStatusAdminController: RequestHandler = async (req, res, next) => {
  try {
    const userId = String(req.params.id || "");
    const status = req.body?.status;
    if (status !== "ACTIVE" && status !== "BLOCKED") {
      return res.status(400).json({ success: false, message: "Status must be ACTIVE or BLOCKED." });
    }
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    if (userId === req.user.id && status === "BLOCKED") {
      return res.status(400).json({ success: false, message: "You cannot block your own admin account." });
    }
    const updated = await userRepository.updateStatusById(userId, status);
    if (!updated) return res.status(404).json({ success: false, message: "User not found." });
    return sendResponse(res, 200, {
      success: true,
      message: `User ${status === "BLOCKED" ? "blocked" : "activated"} successfully.`,
      data: { id: String(updated._id), name: updated.name, email: updated.email, role: updated.role, status: updated.status, createdAt: updated.createdAt ?? null },
    });
  } catch (error) { next(error); }
};
