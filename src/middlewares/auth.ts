import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { userRepository } from "../modules/users/repositories/user.repository.js";
import {
  isStoredUserRole,
  normalizeUserRole,
  type AppUserRole,
  type StoredUserRole,
} from "../modules/users/types/roles.js";

interface AccessTokenPayload {
  userId: string;
  role: StoredUserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: AppUserRole;
      };
    }
  }
}

function isAccessTokenPayload(
  payload: unknown
): payload is AccessTokenPayload {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const value = payload as Record<string, unknown>;

  return (
    typeof value.userId === "string" &&
    value.userId.trim().length > 0 &&
    isStoredUserRole(value.role)
  );
}

export const authMiddleware: RequestHandler = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const token = authHeader.slice("Bearer ".length).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    let decoded: unknown;

    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    if (!isAccessTokenPayload(decoded)) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    if (!mongoose.isValidObjectId(decoded.userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    const user = await userRepository.findUserById(decoded.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication failed.",
      });
    }

    if (user.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Your account is blocked.",
      });
    }

    if (!isStoredUserRole(user.role)) {
      return res.status(401).json({
        success: false,
        message: "Authentication failed.",
      });
    }

    req.user = {
      id: user._id.toString(),
      role: normalizeUserRole(user.role),
    };

    next();
  } catch (error) {
    next(error);
  }
};
