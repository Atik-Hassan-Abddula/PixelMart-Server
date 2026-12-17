import mongoose from "mongoose";
import type { Db } from "mongodb";
import { env } from "./env.js";

export async function connectDB(): Promise<void> {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from the .env file.");
  }

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully!");
    console.log(`Database: ${mongoose.connection.name}`);
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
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
