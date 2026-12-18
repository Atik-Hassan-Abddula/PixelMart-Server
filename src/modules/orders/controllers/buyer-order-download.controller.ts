import type { RequestHandler } from "express";
import { pipeline } from "node:stream/promises";
import { authorizeAndGetDigitalDownload } from "../services/order-download.service.js";

export const downloadPurchasedProductController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const orderId = String(req.params.orderId ?? "");
    const productId = String(req.params.productId ?? "");

    const download = await authorizeAndGetDigitalDownload({
      buyerId: req.user.id,
      orderId,
      productId,
    });

    res.status(200);
    res.setHeader("Content-Type", download.contentType);
    res.setHeader("Content-Length", String(download.contentLength));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${download.filename.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(download.filename)}`
    );

    // Stream from GridFS to response with backpressure.
    await pipeline(download.stream, res);
  } catch (error) {
    if (res.headersSent) {
      // Stream already started; close connection safely.
      if (!res.writableEnded) {
        res.destroy();
      }
      return;
    }
    next(error);
  }
};
