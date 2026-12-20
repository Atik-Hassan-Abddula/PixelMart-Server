import mongoose from "mongoose";
import type { Db } from "mongodb";
import { env } from "./env.js";
import { resolveMongoConnectionConfig, TEST_DB_NAME } from "./db-safety.js";

type ConnectFn = (uri: string, options: { serverSelectionTimeoutMS: number }) => Promise<unknown>;
type DisconnectFn = () => Promise<unknown>;

export interface MongoConnectDeps {
  connect: ConnectFn;
  disconnect: DisconnectFn;
  getReadyState: () => number;
  getDbName: () => string | undefined;
  getConnectionConfig?: () => { mode: "normal" | "test"; uri: string; expectedDbName: string | null };
}

const defaultDeps: MongoConnectDeps = {
  connect: (uri, options) => mongoose.connect(uri, options),
  disconnect: () => mongoose.disconnect(),
  getReadyState: () => mongoose.connection.readyState,
  getDbName: () => mongoose.connection.name,
};

let connectPromise: Promise<void> | null = null;

function isAlreadyConnectedError(error: unknown): boolean {
  return error instanceof Error && /already connected|connected/i.test(error.message);
}

export function resetMongoConnectionStateForTests(): void {
  connectPromise = null;
}

export async function connectDB(deps: MongoConnectDeps = defaultDeps): Promise<void> {
  if (deps.getReadyState() === 1) {
    return;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    const connectionConfig = (deps.getConnectionConfig ?? (() => resolveMongoConnectionConfig({
      mode: env.PIXELMART_DB_MODE,
      normalUri: env.MONGODB_URI,
      testUri: env.MONGODB_URI_TEST,
    })))();

    if (connectionConfig.mode === "test") {
      console.log(
        `PixelMart DB mode: test (isolated). Validated target database name: ${connectionConfig.expectedDbName ?? "unknown"}.`
      );
      console.log("Test mode safety guard active: only pixelmart_test is allowed.");
    }

    try {
      if (deps.getReadyState() !== 1) {
        await deps.connect(connectionConfig.uri, {
          serverSelectionTimeoutMS: 10000,
        });
      }

      console.log("MongoDB connected successfully!");
      console.log(`Database: ${deps.getDbName() ?? "unknown"}`);

      // Defense in depth: if the connected name is unexpected in test mode, stop immediately.
      if (connectionConfig.mode === "test" && deps.getDbName() !== TEST_DB_NAME) {
        try {
          await deps.disconnect();
        } catch {
          // Ignore disconnect errors; fail closed below.
        }
        throw new Error("Refusing to continue: test mode connected to an unexpected database.");
      }
    } catch (error) {
      // If a concurrent caller connected successfully between checks, treat as connected.
      if (deps.getReadyState() === 1 && isAlreadyConnectedError(error)) {
        return;
      }

      // Ensure failed/disconnected attempts can be retried by later invocations.
      if (deps.getReadyState() !== 1) {
        try {
          await deps.disconnect();
        } catch {
          // Best effort cleanup only.
        }
      }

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
  })();

  try {
    await connectPromise;
  } catch (error) {
    // Clear failed attempt so the next request can retry.
    connectPromise = null;
    throw error;
  } finally {
    // Keep a resolved promise only while connected; disconnected state allows reconnect.
    if (deps.getReadyState() !== 1) {
      connectPromise = null;
    }
  }
}

export function getMongoDb(): Db {
  const db = mongoose.connection.db;

  if (!db) {
    throw new Error("MongoDB is not connected. Call connectDB() before accessing the database.");
  }

  // Mongoose bundles its own mongodb type copy; runtime object is the same driver Db.
  return db as unknown as Db;
}
