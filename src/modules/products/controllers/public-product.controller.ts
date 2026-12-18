import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import {
  getPublicProductById,
  listPublicProducts,
} from "../services/public-product.service.js";
import { getPublicProductImageStream } from "../services/public-product-image.service.js";
import { parsePublicProductListQuery } from "../validations/public-product.validation.js";

export const listPublicProductsController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const parsed = parsePublicProductListQuery(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters.",
        errors: parsed.errors,
      });
    }

    const result = await listPublicProducts(parsed.data);

    return sendResponse(res, 200, {
      success: true,
      message: "Products retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicProductByIdController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const product = await getPublicProductById(String(req.params.id ?? ""));

    return sendResponse(res, 200, {
      success: true,
      message: "Product retrieved successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicProductThumbnailController: RequestHandler = async (req, res, next) => {
  try {
    const file = await getPublicProductImageStream({
      productId: String(req.params.id ?? ""),
      kind: "thumbnail",
    });

    res.setHeader("Content-Type", file.contentType);
    if (typeof file.contentLength === "number") res.setHeader("Content-Length", String(file.contentLength));
    if (file.lastModified) res.setHeader("Last-Modified", file.lastModified.toUTCString());
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");

    file.stream.on("error", (error) => next(error));
    file.stream.pipe(res);
  } catch (error) {
    next(error);
  }
};

export const getPublicProductPreviewController: RequestHandler = async (req, res, next) => {
  try {
    const indexRaw = String(req.params.index ?? "");
    const index = /^\d+$/.test(indexRaw) ? Number.parseInt(indexRaw, 10) : NaN;
    const file = await getPublicProductImageStream({
      productId: String(req.params.id ?? ""),
      kind: "preview",
      previewIndex: index,
    });

    res.setHeader("Content-Type", file.contentType);
    if (typeof file.contentLength === "number") res.setHeader("Content-Length", String(file.contentLength));
    if (file.lastModified) res.setHeader("Last-Modified", file.lastModified.toUTCString());
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");

    file.stream.on("error", (error) => next(error));
    file.stream.pipe(res);
  } catch (error) {
    next(error);
  }
};
