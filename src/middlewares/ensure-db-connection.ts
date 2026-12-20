import type { RequestHandler } from "express";
import { connectDB } from "../config/db.js";

export function createEnsureDbConnectionMiddleware(deps: { connect: () => Promise<void> } = { connect: () => connectDB() }): RequestHandler {
  return async (_req, _res, next) => {
    try {
      await deps.connect();
      next();
    } catch (error) {
      const err = error instanceof Error ? error : new Error("Database initialization failed.");
      (err as Error & { statusCode?: number }).statusCode = 503;
      if (!err.message || err.message === "MongoDB connection failed.") {
        err.message = "Database service is temporarily unavailable.";
      } else if ((err as Error & { statusCode?: number }).statusCode === 503 && err.message.startsWith("Refusing to continue:")) {
        // Preserve safety-guard failures as controlled server errors without leaking internals beyond existing safe message.
        (err as Error & { statusCode?: number }).statusCode = 500;
      }
      next(err);
    }
  };
}

export const ensureDbConnection: RequestHandler = createEnsureDbConnectionMiddleware();
