import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { uploadSellerProductFile } from "../services/seller-product-upload.service.js";
import type { StorageFileKind } from "../../../services/storage/storage.types.js";

function getHeaderString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return undefined;
}

function resolveOriginalFilename(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const header = getHeaderString(req.headers["x-original-filename"]);
  const query = typeof req.query.filename === "string" ? req.query.filename : undefined;
  return (header ?? query ?? "").trim();
}

function resolveMimeType(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const explicit = getHeaderString(req.headers["x-mime-type"]);
  const query = typeof req.query.mimeType === "string" ? req.query.mimeType : undefined;
  if (explicit?.trim()) return explicit.trim();
  if (query?.trim()) return query.trim();

  const contentType = getHeaderString(req.headers["content-type"]) ?? "";
  const normalized = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  // application/octet-stream is generic; require explicit mime type in that case.
  if (normalized && normalized !== "application/octet-stream") return normalized;
  return "";
}

function makeUploadController(kind: StorageFileKind, label: string): RequestHandler {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: "Authentication required." });
      }

      const body = req.body;
      if (!Buffer.isBuffer(body)) {
        return res.status(400).json({
          success: false,
          message: "Invalid upload payload. Send the raw file bytes as application/octet-stream.",
        });
      }

      const originalFilename = resolveOriginalFilename(req as never);
      const mimeType = resolveMimeType(req as never);

      if (!originalFilename) {
        return res.status(400).json({ success: false, message: "x-original-filename header (or filename query) is required." });
      }
      if (!mimeType) {
        return res.status(400).json({ success: false, message: "x-mime-type header (or mimeType query) is required." });
      }

      const result = await uploadSellerProductFile({
        sellerId: req.user.id,
        kind,
        originalFilename,
        mimeType,
        size: body.length,
        body,
      });

      return sendResponse(res, 201, {
        success: true,
        message: `${label} uploaded successfully.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const uploadSellerThumbnailController = makeUploadController("thumbnail", "Thumbnail");
export const uploadSellerPreviewController = makeUploadController("preview", "Preview image");
export const uploadSellerDigitalFileController = makeUploadController("digitalFile", "Digital file");
