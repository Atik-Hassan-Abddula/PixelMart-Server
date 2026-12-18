import mongoose from "mongoose";
import { connectDB, getMongoDb } from "../config/db.js";
import {
  GRIDFS_BUCKET_NAME,
  getGridFSBucket,
} from "../services/storage/storage.service.js";

async function verifyGridFSStorage(): Promise<void> {
  try {
    await connectDB();

    const db = getMongoDb();
    const bucket = getGridFSBucket();
    const collectionNames = new Set([
      `${GRIDFS_BUCKET_NAME}.files`,
      `${GRIDFS_BUCKET_NAME}.chunks`,
    ]);

    // Read-only queries; does not create collections/documents or alter data.
    const existingCollections = (
      await db.listCollections({}, { nameOnly: true }).toArray()
    ).filter((collection) => collectionNames.has(collection.name));

    await bucket.find({}).limit(1).toArray();

    console.log(
      `MongoDB GridFS bucket "${GRIDFS_BUCKET_NAME}" is reachable.`
    );
    console.log(
      `Existing GridFS collections: ${
        existingCollections.length > 0
          ? existingCollections.map((collection) => collection.name).join(", ")
          : "none yet (created on first upload)"
      }.`
    );
  } catch {
    console.error(
      "GridFS storage verification failed. Check MongoDB connectivity and configuration."
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => undefined);
  }
}

void verifyGridFSStorage();
