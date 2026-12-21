import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import { userRepository } from "../repositories/user.repository.js";
import { isStoredUserRole, normalizeUserRole } from "../types/roles.js";
import { isAssignableUserRole, updateUserRoleAsAdmin, updateUserStatusAsAdmin } from "../services/admin-user.service.js";
import { getMyProfile, setMyProfileImage, updateMyProfileName } from "../services/user-profile.service.js";
import { uploadFile, getFileMetadata, getObjectStream, deleteObject } from "../../../services/storage/storage.service.js";
import { StorageError, StorageValidationError } from "../../../services/storage/storage.errors.js";

function resolveAvatarUrl(userId: string, image: string | null | undefined): string | null {
  if (typeof image !== "string") return null;
  const v = image.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v;
  // stored as storageId
  return `/api/users/${encodeURIComponent(userId)}/avatar`;
}

function toProfileDto(user: { id: string; name: string; email: string; role: "BUYER" | "SELLER" | "ADMIN"; status: string; image: string | null; createdAt?: unknown }) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    image: resolveAvatarUrl(user.id, user.image),
    createdAt: user.createdAt ?? null,
  };
}

export const getCurrentUserProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const profile = await getMyProfile(req.user.id);
    return sendResponse(res, 200, {
      success: true,
      message: "Profile retrieved successfully.",
      data: toProfileDto(profile),
    });
  } catch (error) {
    next(error);
  }
};

export const updateCurrentUserProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return sendResponse(res, 401, { success: false, message: "Authentication required.", data: null });
    }

    const name = typeof req.body?.name === "string" ? req.body.name : "";
    const updated = await updateMyProfileName(req.user.id, name);
    return sendResponse(res, 200, {
      success: true,
      message: "Profile updated successfully.",
      data: toProfileDto(updated),
    });
  } catch (error) {
    const statusCode = (error as { statusCode?: number } | null)?.statusCode;
    if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
      return sendResponse(res, statusCode, { success: false, message: error instanceof Error ? error.message : "Request failed.", data: null });
    }
    next(error);
  }
};

export const uploadMyAvatarController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return sendResponse(res, 401, { success: false, message: "Authentication required.", data: null });
    }

    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      return sendResponse(res, 400, { success: false, message: "An image file is required.", data: null });
    }

    const originalFilename = (req.headers["x-file-name"] as string | undefined) || "avatar.jpg";
    const mimeType = (req.headers["content-type"] as string | undefined) || "application/octet-stream";

    let stored;
    try {
      stored = await uploadFile({
        kind: "profileImage",
        originalFilename,
        mimeType,
        size: body.length,
        uploaderId: req.user.id,
        body,
      });
    } catch (error) {
      if (error instanceof StorageValidationError) {
        return sendResponse(res, 400, { success: false, message: error.message, data: null });
      }
      if (error instanceof StorageError) {
        return sendResponse(res, error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 500, {
          success: false,
          message: "Unable to upload profile image.",
          data: null,
        });
      }
      throw error;
    }

    // remove old stored avatar if it was a storage id (not external URL)
    const existing = await userRepository.findUserById(req.user.id);
    const oldImage = typeof (existing as { image?: unknown } | null)?.image === "string" ? String((existing as { image?: string }).image) : "";
    if (oldImage && !/^https?:\/\//i.test(oldImage) && oldImage !== stored.storageId) {
      try { await deleteObject(oldImage); } catch { /* best effort */ }
    }

    const updated = await setMyProfileImage(req.user.id, stored.storageId);
    return sendResponse(res, 200, {
      success: true,
      message: "Profile picture updated successfully.",
      data: toProfileDto(updated),
    });
  } catch (error) {
    const statusCode = (error as { statusCode?: number } | null)?.statusCode;
    if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
      return sendResponse(res, statusCode, { success: false, message: error instanceof Error ? error.message : "Request failed.", data: null });
    }
    next(error);
  }
};

export const removeMyAvatarController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return sendResponse(res, 401, { success: false, message: "Authentication required.", data: null });
    }
    const existing = await userRepository.findUserById(req.user.id);
    if (!existing) return sendResponse(res, 404, { success: false, message: "User not found.", data: null });

    const oldImage = typeof (existing as { image?: unknown }).image === "string" ? String((existing as { image?: string }).image) : "";
    if (oldImage && !/^https?:\/\//i.test(oldImage)) {
      try { await deleteObject(oldImage); } catch { /* best effort */ }
    }

    const updated = await setMyProfileImage(req.user.id, null);
    return sendResponse(res, 200, {
      success: true,
      message: "Profile picture removed successfully.",
      data: toProfileDto(updated),
    });
  } catch (error) {
    next(error);
  }
};

export const getUserAvatarController: RequestHandler = async (req, res, next) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid user id." });
    }
    const user = await userRepository.findUserById(id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const image = typeof (user as { image?: unknown }).image === "string" ? String((user as { image?: string }).image).trim() : "";
    if (!image) return res.status(404).json({ success: false, message: "Avatar not found." });
    if (/^https?:\/\//i.test(image)) {
      return res.redirect(image);
    }

    try {
      // ensure it's a profile image; metadata lookup validates existence
      const meta = await getFileMetadata(image);
      if (meta.kind !== "profileImage") {
        return res.status(404).json({ success: false, message: "Avatar not found." });
      }
      const obj = await getObjectStream(image);
      res.setHeader("Content-Type", obj.contentType);
      res.setHeader("Content-Length", String(obj.contentLength));
      res.setHeader("Cache-Control", "no-store, max-age=0");
      obj.stream.pipe(res);
      return;
    } catch (error) {
      if (error instanceof StorageError && error.statusCode === 404) {
        return res.status(404).json({ success: false, message: "Avatar not found." });
      }
      throw error;
    }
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
