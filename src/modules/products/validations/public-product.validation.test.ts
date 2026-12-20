import test from "node:test";
import assert from "node:assert/strict";
import { parsePublicProductListQuery } from "./public-product.validation.js";

test("parsePublicProductListQuery accepts combined filters and sort", () => {
  const result = parsePublicProductListQuery({
    page: "2",
    limit: "12",
    search: "design",
    category: "507f1f77bcf86cd799439011",
    minPrice: "10",
    maxPrice: "100",
    minRating: "4",
    fileType: "pdf",
    sort: "price_asc",
  });

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.deepEqual(result.data, {
    page: 2,
    limit: 12,
    sort: "price_asc",
    search: "design",
    category: "507f1f77bcf86cd799439011",
    minPrice: 10,
    maxPrice: 100,
    minRating: 4,
    fileType: "pdf",
  });
});

test("parsePublicProductListQuery rejects invalid ranges and values", () => {
  const result = parsePublicProductListQuery({
    page: "0",
    limit: "100",
    minPrice: "50",
    maxPrice: "10",
    minRating: "6",
    fileType: "exe",
  });

  assert.equal(result.success, false);
  if (result.success) return;
  const fields = result.errors.map((e) => e.field);
  assert(fields.includes("page"));
  assert(fields.includes("limit"));
  assert(fields.includes("minPrice"));
  assert(fields.includes("minRating"));
  assert(fields.includes("fileType"));
});

test("parsePublicProductListQuery rejects unsupported sort", () => {
  const result = parsePublicProductListQuery({ sort: "popular" });
  assert.equal(result.success, false);
  if (result.success) return;
  assert(result.errors.some((e) => e.field === "sort"));
});

test("parsePublicProductListQuery normalizes file type aliases", () => {
  const result = parsePublicProductListQuery({ fileType: "image/vnd.adobe.photoshop" });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.fileType, "psd");
});
