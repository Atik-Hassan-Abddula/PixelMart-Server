
import type { RequestHandler } from "express";
import { registerUser } from "../services/auth.service.js";
import { loginUser } from "../services/login.service.js";
import { sendResponse } from "../../../utils/api-response.js";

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
