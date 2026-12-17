export const APP_USER_ROLES = ["ADMIN", "SELLER", "BUYER"] as const;
export type AppUserRole = (typeof APP_USER_ROLES)[number];

export const LEGACY_USER_ROLE = "USER" as const;
export type LegacyUserRole = typeof LEGACY_USER_ROLE;

export type StoredUserRole = AppUserRole | LegacyUserRole;

export function normalizeUserRole(role: unknown): AppUserRole {
  if (role === LEGACY_USER_ROLE) {
    return "BUYER";
  }

  if (role === "ADMIN" || role === "SELLER" || role === "BUYER") {
    return role;
  }

  throw new Error("Invalid user role.");
}

export function isStoredUserRole(value: unknown): value is StoredUserRole {
  return (
    value === "ADMIN" ||
    value === "SELLER" ||
    value === "BUYER" ||
    value === "USER"
  );
}
