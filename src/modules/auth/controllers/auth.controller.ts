
import type { RequestHandler } from "express";
import { registerUser } from "../services/auth.service.js";
import { loginUser } from "../services/login.service.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { sendResponse } from "../../../utils/api-response.js";
import { isStoredUserRole, normalizeUserRole } from "../../users/types/roles.js";

export const registerController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const user = await registerUser(req.body);

    return sendResponse(res, 201, {
      success: true,
      message: "Account registered successfully.",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const loginController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const result = await loginUser(req.body);

    return sendResponse(res, 200, {
      success: true,
      message: "Login successful.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getMeController: RequestHandler = async (req, res, next) => {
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
