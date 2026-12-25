import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import bcrypt from "bcryptjs";
import { env } from "./env.js";
import { getMongoDb } from "./db.js";
import { safeNotify } from "../modules/notifications/services/notification.service.js";
import { notifyUserRegistered } from "../modules/notifications/services/notification.events.js";

const BCRYPT_SALT_ROUNDS = 12;

function createAuth() {
  const googleOAuthEnabled =
    env.GOOGLE_CLIENT_ID.trim().length > 0 &&
    env.GOOGLE_CLIENT_SECRET.trim().length > 0;

  const isProduction = env.NODE_ENV === "production";

  return betterAuth({
    appName: "PixelMart",
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.CLIENT_URL],
    // Cross-site frontend/backend deployments (e.g. separate Vercel domains) require
    // SameSite=None + Secure cookies. Keep localhost/dev compatible.
    advanced: {
      useSecureCookies: isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction,
        path: "/",
      },
    },
    database: mongodbAdapter(getMongoDb(), {
      usePlural: true,
    }),
    emailAndPassword: {
      enabled: true,
      // Assignment-10 minimum: >=6 chars, with uppercase and lowercase checks enforced in app validation.
      minPasswordLength: 6,
      maxPasswordLength: 128,
      password: {
        hash: async (password) => {
          return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
        },
        verify: async ({ hash, password }) => {
          return bcrypt.compare(password, hash);
        },
      },
    },
    ...(googleOAuthEnabled
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID.trim(),
              clientSecret: env.GOOGLE_CLIENT_SECRET.trim(),
            },
          },
        }
      : {}),
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            // Defense in depth: public sign-up (email/password or social OAuth)
            // must never create privileged or blocked accounts. Role/status are
            // controlled by backend policy, not by client input or provider profile data.
            return {
              data: {
                ...user,
                role: "BUYER",
                status: "ACTIVE",
              },
            };
          },
          after: async (user) => {
            // Best-effort platform notification for admins. Must never block or fail sign-up.
            const created = user as { id?: unknown; _id?: unknown; name?: unknown };
            const rawId = created.id ?? created._id;
            const userId = typeof rawId === "string" ? rawId : rawId ? String(rawId) : "";
            await safeNotify("user registration notifications", () =>
              notifyUserRegistered({
                userId,
                name: typeof created.name === "string" ? created.name : null,
              })
            );
          },
        },
      },
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "BUYER",
          input: false,
        },
        status: {
          type: "string",
          required: false,
          defaultValue: "ACTIVE",
          input: false,
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let authInstance: Auth | undefined;

export function getAuth(): Auth {
  if (!authInstance) {
    // Accessing the native DB happens here (not at module import time).
    // connectDB() must complete before the first getAuth() call.
    authInstance = createAuth();
  }

  return authInstance;
}
