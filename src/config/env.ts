import "dotenv/config";

const parsedPort = Number(process.env.PORT ?? 5000);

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
};
