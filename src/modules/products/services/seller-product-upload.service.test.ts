import test from "node:test";
import assert from "node:assert/strict";
import { uploadSellerProductFile } from "./seller-product-upload.service.js";

test("uploadSellerProductFile rejects missing seller identity", async () => {
  await assert.rejects(() => uploadSellerProductFile({
    sellerId: "",
    kind: "thumbnail",
    originalFilename: "a.jpg",
    mimeType: "image/jpeg",
    size: 1,
    body: Buffer.from([1]),
  }), (err: unknown) => {
    const e = err as { statusCode?: number; message?: string };
    return e.statusCode === 401;
  });
});

test("uploadSellerProductFile rejects missing body", async () => {
  await assert.rejects(() => uploadSellerProductFile({
    sellerId: "507f1f77bcf86cd799439011",
    kind: "thumbnail",
    originalFilename: "a.jpg",
    mimeType: "image/jpeg",
    size: 1,
    body: Buffer.alloc(0),
  }), (err: unknown) => {
    const e = err as { statusCode?: number; message?: string };
    return e.statusCode === 400;
  });
});
