import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { userRepository } from "../repositories/user.repository.js";
import { isStoredUserRole, normalizeUserRole } from "../types/roles.js";

export const getCurrentUserProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await userRepository.findUserById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (!isStoredUserRole(user.role)) {
      return res.status(500).json({
        success: false,
        message: "Internal Server Error",
      });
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
