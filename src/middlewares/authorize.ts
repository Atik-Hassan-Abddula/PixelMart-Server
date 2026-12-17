import type { RequestHandler } from "express";
import type { AppUserRole } from "../modules/users/types/roles.js";

export const authorizeRoles = (
  ...allowedRoles: AppUserRole[]
): RequestHandler => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
};
