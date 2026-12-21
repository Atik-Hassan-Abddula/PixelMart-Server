import { userRepository } from "../repositories/user.repository.js";
import { isStoredUserRole, normalizeUserRole } from "../types/roles.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

export async function getMyProfile(userId: string) {
  const user = await userRepository.findUserById(userId);
  if (!user) throw createHttpError("User not found.", 404);
  if (!isStoredUserRole(user.role)) throw createHttpError("Invalid user role.", 500);

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: normalizeUserRole(user.role),
    status: user.status,
    image: ((): string | null => { const img = ( user as { image?: unknown }).image; return typeof img === "string" && img.trim() ? img : null; })(),
    createdAt: user.createdAt,
  };
}

export async function updateMyProfileName(userId: string, name: string) {
  const normalizedName = name.trim();
  if (!normalizedName) throw createHttpError("Name is required.", 400);
  if (normalizedName.length < 2) throw createHttpError("Name must be at least 2 characters long.", 400);
  if (normalizedName.length > 50) throw createHttpError("Name cannot exceed 50 characters.", 400);

  const updated = await userRepository.updateProfileById(userId, { name: normalizedName });
  if (!updated) throw createHttpError("User not found.", 404);
  if (!isStoredUserRole(updated.role)) throw createHttpError("Invalid user role.", 500);

  return {
    id: String(updated._id),
    name: updated.name,
    email: updated.email,
    role: normalizeUserRole(updated.role),
    status: updated.status,
    image: ((): string | null => { const img = ( updated as { image?: unknown }).image; return typeof img === "string" && img.trim() ? img : null; })(),
    createdAt: updated.createdAt,
  };
}

export async function setMyProfileImage(userId: string, image: string | null) {
  const updated = await userRepository.updateImageById(userId, image);
  if (!updated) throw createHttpError("User not found.", 404);
  if (!isStoredUserRole(updated.role)) throw createHttpError("Invalid user role.", 500);
  return {
    id: String(updated._id),
    name: updated.name,
    email: updated.email,
    role: normalizeUserRole(updated.role),
    status: updated.status,
    image: ((): string | null => { const img = ( updated as { image?: unknown }).image; return typeof img === "string" && img.trim() ? img : null; })(),
    createdAt: updated.createdAt,
  };
}
