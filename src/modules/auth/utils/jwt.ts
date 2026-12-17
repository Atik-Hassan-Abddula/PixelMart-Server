
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../../config/env.js";
import {
  normalizeUserRole,
  type StoredUserRole,
} from "../../users/types/roles.js";

interface AccessTokenPayload {
  userId: string;
  role: StoredUserRole;
}

export function generateAccessToken(
  payload: AccessTokenPayload
): string {
  const options: SignOptions = {
    expiresIn: "1d",
  };

  return jwt.sign(
    {
      userId: payload.userId,
      role: normalizeUserRole(payload.role),
    },
    env.JWT_SECRET,
    options
  );
}
