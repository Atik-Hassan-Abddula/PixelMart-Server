import mongoose from "mongoose";
import type { Db } from "mongodb";
import { env } from "./env.js";
import { resolveMongoConnectionConfig, TEST_DB_NAME } from "./db-safety.js";

export async function connectDB(): Promise<void> {
  const connectionConfig = resolveMongoConnectionConfig({
    mode: env.PIXELMART_DB_MODE,
    normalUri: env.MONGODB_URI,
    testUri: env.MONGODB_URI_TEST,
  });

  if (connectionConfig.mode === "test") {
    console.log(
      `PixelMart DB mode: test (isolated). Validated target database name: ${connectionConfig.expectedDbName ?? "unknown"}.`
    );
    console.log("Test mode safety guard active: only pixelmart_test is allowed.");
  }

  try {
    await mongoose.connect(connectionConfig.uri, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully!");
    console.log(`Database: ${mongoose.connection.name}`);

    // Defense in depth: if the connected name is unexpected in test mode, stop immediately.
    if (
      connectionConfig.mode === "test" &&
      mongoose.connection.name !== TEST_DB_NAME
    ) {
      try {
        await mongoose.disconnect();
      } catch {
        // Ignore disconnect errors; fail closed below.
      }
      throw new Error(
        "Refusing to continue: test mode connected to an unexpected database."
      );
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith("Refusing to continue:") ||
        error.message.includes("MONGODB_URI_TEST") ||
        error.message.includes("PIXELMART_DB_MODE") ||
        error.message.includes("pixelmart_test"))
    ) {
      throw error;
    }

    // Avoid logging raw driver errors because they may contain credentials/URIs.
    console.error("MongoDB connection failed.");
    throw new Error("MongoDB connection failed.");
  }
}

export function getMongoDb(): Db {
  const db = mongoose.connection.db;

  if (!db) {
    throw new Error(
      "MongoDB is not connected. Call connectDB() before accessing the database."
    );
  }

  // Mongoose bundles its own mongodb type copy; runtime object is the same driver Db.
  return db as unknown as Db;
}
