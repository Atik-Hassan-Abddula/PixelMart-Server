import { uploadFile } from "../../../services/storage/storage.service.js";
import { StorageError, StorageValidationError } from "../../../services/storage/storage.errors.js";
import type { StorageFileKind, StoredFileMetadata } from "../../../services/storage/storage.types.js";

export interface SellerUploadResult {
  storageId: string;
  kind: StorageFileKind;
  mimeType: string;
  size: number;
  originalFilename: string;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function toSafeResult(metadata: StoredFileMetadata): SellerUploadResult {
  return {
    storageId: metadata.storageId,
    kind: metadata.kind,
    mimeType: metadata.mimeType,
    size: metadata.size,
    originalFilename: metadata.originalFilename,
    // uploaderId intentionally omitted from response; ownership is enforced server-side.
  };
}

export async function uploadSellerProductFile(args: {
  sellerId: string;
  kind: StorageFileKind;
  originalFilename: string;
  mimeType: string;
  size: number;
  body: Buffer;
}): Promise<SellerUploadResult> {
  const sellerId = typeof args.sellerId === "string" ? args.sellerId.trim() : "";
  if (!sellerId) {
    throw createHttpError("Authentication required.", 401);
  }

  if (!Buffer.isBuffer(args.body) || args.body.length === 0) {
    throw createHttpError("A file body is required.", 400);
  }

  try {
    const stored = await uploadFile({
      kind: args.kind,
      originalFilename: args.originalFilename,
      mimeType: args.mimeType,
      size: args.size,
      uploaderId: sellerId, // derived from authenticated session only
      body: args.body,
    });
    return toSafeResult(stored);
  } catch (error) {
    if (error instanceof StorageValidationError) {
      throw createHttpError(error.message, error.statusCode);
    }
    if (error instanceof StorageError) {
      // Do not leak internal storage details.
      throw createHttpError(
        error.statusCode === 404 ? "File not found." : "Unable to store file.",
        error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 500,
      );
    }
    throw error;
  }
}
