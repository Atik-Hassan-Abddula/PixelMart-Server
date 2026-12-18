import { getFileMetadata } from "../../../services/storage/storage.service.js";
import { StorageError } from "../../../services/storage/storage.errors.js";
import type {
  StorageFileKind,
  StoredFileMetadata,
} from "../../../services/storage/storage.types.js";
import { PRODUCT_PREVIEW_IMAGES_MAX_COUNT } from "../types/product.constants.js";

export interface ProductStorageReferences {
  thumbnailFileId: string;
  previewImageFileIds?: readonly string[];
  digitalFileId: string;
}

export interface VerifiedProductStorageReferences {
  thumbnail: StoredFileMetadata;
  previewImages: StoredFileMetadata[];
  digitalFile: StoredFileMetadata;
  fileType: string;
  fileSize: number;
}

function createProductStorageError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

async function getVerifiedProductFile(
  sellerId: string,
  storageId: string,
  expectedKind: StorageFileKind,
  label: string
): Promise<StoredFileMetadata> {
  let metadata: StoredFileMetadata;

  try {
    metadata = await getFileMetadata(storageId);
  } catch (error) {
    if (
      error instanceof StorageError &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      throw createProductStorageError(
        `The ${label} file reference is invalid or unavailable.`,
        400
      );
    }

    throw error;
  }

  if (metadata.kind !== expectedKind || metadata.uploaderId !== sellerId) {
    throw createProductStorageError(
      `The ${label} file reference is invalid or unavailable.`,
      400
    );
  }

  return metadata;
}

/**
 * Verifies GridFS references for a product against the authenticated seller.
 * File ownership and file kind are checked server-side; the returned
 * fileType/fileSize come from GridFS metadata, never from the client.
 */
export async function verifyProductStorageReferences(
  sellerId: string,
  references: ProductStorageReferences
): Promise<VerifiedProductStorageReferences> {
  const normalizedSellerId =
    typeof sellerId === "string" ? sellerId.trim() : "";

  if (!normalizedSellerId) {
    throw createProductStorageError(
      "Authenticated seller identity is required.",
      401
    );
  }

  const previewImageFileIds = references.previewImageFileIds ?? [];

  if (previewImageFileIds.length > PRODUCT_PREVIEW_IMAGES_MAX_COUNT) {
    throw createProductStorageError(
      `A product can have at most ${PRODUCT_PREVIEW_IMAGES_MAX_COUNT} preview images.`,
      400
    );
  }

  if (
    new Set(previewImageFileIds.map((id) => id.toLowerCase())).size !==
    previewImageFileIds.length
  ) {
    throw createProductStorageError(
      "Preview image file IDs must be unique.",
      400
    );
  }

  const [thumbnail, previewImages, digitalFile] = await Promise.all([
    getVerifiedProductFile(
      normalizedSellerId,
      references.thumbnailFileId,
      "thumbnail",
      "thumbnail"
    ),
    Promise.all(
      previewImageFileIds.map((storageId) =>
        getVerifiedProductFile(
          normalizedSellerId,
          storageId,
          "preview",
          "preview image"
        )
      )
    ),
    getVerifiedProductFile(
      normalizedSellerId,
      references.digitalFileId,
      "digitalFile",
      "digital product"
    ),
  ]);

  return {
    thumbnail,
    previewImages,
    digitalFile,
    fileType: digitalFile.mimeType,
    fileSize: digitalFile.size,
  };
}
