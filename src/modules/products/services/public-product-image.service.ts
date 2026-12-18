import mongoose from "mongoose";
import { productRepository } from "../../products/repositories/product.repository.js";
import { getObjectStream } from "../../../services/storage/storage.service.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

const ALLOWED_IMAGE_KINDS = new Set(["thumbnail", "preview"]);
const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function getPublicProductImageStream(params: {
  productId: string;
  kind: "thumbnail" | "preview";
  previewIndex?: number;
}) {
  const { productId, kind } = params;
  if (!mongoose.isValidObjectId(productId)) {
    throw createHttpError("Invalid product ID.", 400);
  }

  const product = await productRepository.findPublicById(productId);
  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  let storageId: string | null = null;
  if (kind === "thumbnail") {
    storageId = product.thumbnailFileId ? String(product.thumbnailFileId) : null;
  } else {
    const index = params.previewIndex;
    if (index === undefined || !Number.isInteger(index) || index < 0) {
      throw createHttpError("Invalid preview image index.", 400);
    }
    const ids = (product.previewImageFileIds ?? []).map((id: unknown) => String(id));
    storageId = ids[index] ?? null;
  }

  if (!storageId) {
    throw createHttpError("Image not found.", 404);
  }
  if (!mongoose.isValidObjectId(storageId)) {
    // Should never happen for valid stored data; do not leak details.
    throw createHttpError("Image not found.", 404);
  }

  const file = await getObjectStream(storageId);

  // Ensure the stored object is actually the expected public image type.
  if (!ALLOWED_IMAGE_KINDS.has(file.kind) || file.kind !== kind) {
    throw createHttpError("Image not found.", 404);
  }
  if (!ALLOWED_IMAGE_MIME.has(file.contentType)) {
    throw createHttpError("Image not found.", 404);
  }

  return {
    stream: file.stream,
    contentType: file.contentType,
    contentLength: file.contentLength,
    lastModified: file.lastModified,
  };
}
