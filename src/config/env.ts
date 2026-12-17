import "dotenv/config";

const parsedPort = Number(process.env.PORT ?? 5000);
const jwtSecret = process.env.JWT_SECRET;
const betterAuthSecret = process.env.BETTER_AUTH_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET is missing or too short. Please provide a secret with at least 32 characters."
  );
}

if (!betterAuthSecret || betterAuthSecret.length < 32) {
  throw new Error(
    "BETTER_AUTH_SECRET is missing or too short. Please provide a secret with at least 32 characters."
  );
}

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT:
    Number.isInteger(parsedPort) &&
    parsedPort > 0 &&
    parsedPort <= 65535
      ? parsedPort
      : 5000,
  CLIENT_URL: process.env.CLIENT_URL ?? "http://localhost:3000",
  MONGODB_URI: process.env.MONGODB_URI ?? "",
  BETTER_AUTH_SECRET: betterAuthSecret,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:5000",
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "1d",
};
