
import { userRepository } from "../../users/repositories/user.repository.js";
import type { LoginInput } from "../validations/auth.validation.js";
import { comparePassword } from "../utils/password.js";
import { generateAccessToken } from "../utils/jwt.js";
import { normalizeUserRole } from "../../users/types/roles.js";

export async function loginUser(input: LoginInput) {
  const user = await userRepository.findUserByEmail(input.email);

  if (!user) {
    throw Object.assign(new Error("Invalid email or password."), {
      statusCode: 401,
    });
  }

  if (!user.password) {
    throw Object.assign(new Error("Invalid email or password."), {
      statusCode: 401,
    });
  }

  const isPasswordValid = await comparePassword(
    input.password,
    user.password
  );

  if (!isPasswordValid) {
    throw Object.assign(new Error("Invalid email or password."), {
      statusCode: 401,
    });
  }

  if (user.status !== "ACTIVE") {
    throw Object.assign(new Error("Your account is blocked."), {
      statusCode: 403,
    });
  }

  const role = normalizeUserRole(user.role);

  const accessToken = generateAccessToken({
    userId: user._id.toString(),
    role,
  });

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role,
      status: user.status,
      createdAt: user.createdAt,
    },
    accessToken,
  };
}
