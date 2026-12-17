import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../config/auth.js";
import { userRepository } from "../modules/users/repositories/user.repository.js";
import { isStoredUserRole, normalizeUserRole } from "../modules/users/types/roles.js";

export const betterAuthSessionMiddleware: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const sessionUserId = session.user?.id;

    if (
      typeof sessionUserId !== "string" ||
      sessionUserId.trim().length === 0 ||
      !mongoose.isValidObjectId(sessionUserId)
    ) {
      return res.status(401).json({
        success: false,
        message: "Authentication failed.",
      });
    }

    const user = await userRepository.findUserById(sessionUserId);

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
