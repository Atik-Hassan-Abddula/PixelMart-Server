import { userRepository } from "../../users/repositories/user.repository.js";
import type { RegisterInput } from "../validations/auth.validation.js";
import { hashPassword } from "../utils/password.js";
import { normalizeUserRole } from "../../users/types/roles.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import { notifyUserRegistered } from "../../notifications/services/notification.events.js";

export async function registerUser(input: RegisterInput) {
  const existingUser = await userRepository.findUserByEmail(input.email);

  if (existingUser) {
    throw Object.assign(new Error("An account with this email already exists."), {
      statusCode: 409,
    });
  }

  const hashedPassword = await hashPassword(input.password);

  const user = await userRepository.createUser({
    name: input.name,
    email: input.email,
    password: hashedPassword,
  });

  await safeNotify("user registration notifications", () =>
    notifyUserRegistered({
      userId: user._id.toString(),
      name: user.name,
    })
  );

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: normalizeUserRole(user.role),
    status: user.status,
    createdAt: user.createdAt,
  };
}
