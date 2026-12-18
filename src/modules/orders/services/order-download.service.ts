import mongoose from "mongoose";
import path from "node:path";
import { Readable } from "node:stream";
import { orderRepository } from "../repositories/order.repository.js";
import { paymentRepository } from "../../payments/repositories/payment.repository.js";
import { getObjectStream } from "../../../services/storage/storage.service.js";
import { StorageError } from "../../../services/storage/storage.errors.js";

interface DownloadEntitlementResult {
  stream: Readable;
  contentType: string;
  contentLength: number;
  filename: string;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

function sanitizeDownloadFilename(name: string, fallback: string): string {
  // Handle both Windows and POSIX separators on every OS before extracting basename.
  const normalized = name.replace(/\\/g, "/");
  const base = path.posix.basename(normalized);

  // Strip CR/LF, quotes, control chars, and unsafe filesystem/header characters.
  const noControls = base.replace(/[\x00-\x1f\x7f"]/g, "").trim();
  const safe = noControls.replace(/[^\w.\-() ]+/g, "_").replace(/_+/g, "_");
  const trimmed = safe.replace(/^[_ .]+|[_ .]+$/g, "");

  const fallbackNormalized = fallback.replace(/\\/g, "/");
  const fallbackBase = path.posix
    .basename(fallbackNormalized)
    .replace(/[\x00-\x1f\x7f"]/g, "")
    .replace(/[^\w.\-() ]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_ .]+|[_ .]+$/g, "");

  const result = (trimmed || fallbackBase || "download.bin").slice(0, 150);
  return result;
}

function extensionForMimeType(mimeType: string): string {
  const map: Record<string, string> = {
    "application/pdf": ".pdf",
    "application/zip": ".zip",
    "application/epub+zip": ".epub",
    "image/vnd.adobe.photoshop": ".psd",
    "application/x-photoshop": ".psd",
  };
  return map[mimeType.toLowerCase()] ?? "";
}

export async function authorizeAndGetDigitalDownload(options: {
  buyerId: string;
  orderId: string;
  productId: string;
}): Promise<DownloadEntitlementResult> {
  const { buyerId, orderId, productId } = options;

  if (!isValidObjectId(buyerId)) {
    throw createHttpError("Authentication required.", 401);
  }

  // Use safe 404 for invalid ids to avoid leaking resource existence.
  if (!isValidObjectId(orderId) || !isValidObjectId(productId)) {
    throw createHttpError("Order not found.", 404);
  }

  const order = await orderRepository.findByIdAndBuyerId(orderId, buyerId);
  if (!order) {
    throw createHttpError("Order not found.", 404);
  }

  if (order.paymentStatus !== "PAID") {
    throw createHttpError("Download is available only for paid orders.", 403);
  }

  if (!order.paymentId) {
    console.error("Paid order is missing payment reference.", { orderId: order._id.toString() });
    throw createHttpError("Download is not available for this order.", 403);
  }

  const payment = await paymentRepository.findById(order.paymentId.toString());
  if (
    !payment ||
    payment.status !== "SUCCEEDED" ||
    payment.orderId.toString() !== order._id.toString() ||
    payment.buyerId.toString() !== buyerId
  ) {
    console.error("Order/payment integrity check failed for download.", {
      orderId: order._id.toString(),
      buyerId,
    });
    throw createHttpError("Download is not available for this order.", 403);
  }

  const item = (order.items ?? []).find(
    (entry) => entry.productId?.toString() === productId
  );
  if (!item) {
    throw createHttpError("Product not found in this order.", 404);
  }

  const digitalFileId = item.digitalFileId?.toString();
  if (!digitalFileId || !isValidObjectId(digitalFileId)) {
    console.error("Paid order item is missing digital file snapshot.", {
      orderId: order._id.toString(),
      productId,
    });
    throw createHttpError("Download is not available for this product.", 404);
  }

  let object;
  try {
    object = await getObjectStream(digitalFileId);
  } catch (error) {
    if (error instanceof StorageError && error.statusCode === 404) {
      throw createHttpError("Digital file not found.", 404);
    }
    if (error instanceof StorageError) {
      throw createHttpError("Unable to access digital file.", 502);
    }
    throw error;
  }

  // Only the purchased digital file may be downloaded through this endpoint.
  if (object.kind !== "digitalFile") {
    console.error("Order download attempted for non-digital file kind.", {
      orderId: order._id.toString(),
      productId,
      kind: object.kind,
    });
    try { object.stream.destroy(); } catch { /* noop */ }
    throw createHttpError("Digital file not found.", 404);
  }

  // Consistency check: file uploader should match purchased seller snapshot.
  if (item.sellerId && object.uploaderId !== item.sellerId.toString()) {
    console.error("Digital file ownership mismatch for paid order download.", {
      orderId: order._id.toString(),
      productId,
    });
    try { object.stream.destroy(); } catch { /* noop */ }
    throw createHttpError("Download is not available for this product.", 403);
  }

  const ext = extensionForMimeType(object.contentType) || path.extname(object.originalFilename || "");
  const baseName = object.originalFilename || `${item.productNameSnapshot || "digital-product"}${ext}`;
  const filename = sanitizeDownloadFilename(baseName, `digital-product${ext || ".bin"}`);

  return {
    stream: object.stream,
    contentType: object.contentType || "application/octet-stream",
    contentLength: object.contentLength,
    filename,
  };
}
