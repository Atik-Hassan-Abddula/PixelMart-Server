import test from "node:test";
import assert from "node:assert/strict";
import { productRepository } from "../repositories/product.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { categoryRepository } from "../../categories/repositories/category.repository.js";
import { sellerVerificationRepository } from "../../seller-verifications/repositories/seller-verification.repository.js";
import { getPublicProductById, listPublicProducts } from "./public-product.service.js";

const sellerId = "507f1f77bcf86cd799439011";
const otherSellerId = "507f1f77bcf86cd799439012";
const categoryId = "507f1f77bcf86cd799439021";
const productId = "507f1f77bcf86cd799439031";
const productId2 = "507f1f77bcf86cd799439032";

function makeProduct(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => productId },
    name: "UI Kit",
    categoryId: { toString: () => categoryId },
    shortDescription: "Short",
    fullDescription: "Full description",
    thumbnailFileId: { toString: () => "507f1f77bcf86cd799439041" },
    previewImageFileIds: [],
    digitalFileId: { toString: () => "507f1f77bcf86cd799439042" },
    regularPrice: 10,
    discountPrice: null,
    tags: ["ui"],
    fileType: "application/zip",
    fileSize: 1234,
    sellerId: { toString: () => sellerId },
    status: "APPROVED",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    averageRating: 4.5,
    reviewCount: 2,
    salesCount: 3,
    ...overrides,
  };
}

test("listPublicProducts marks seller isVerified true only for APPROVED verification", async () => {
  const origAgg = productRepository.aggregatePublicProducts;
  const origUsers = userRepository.findUsersByIds;
  const origCats = categoryRepository.findByIds;
  const origApproved = sellerVerificationRepository.findApprovedSellerIds;
  try {
    productRepository.aggregatePublicProducts = (async () => [{
      products: [
        makeProduct({ _id: { toString: () => productId }, sellerId: { toString: () => sellerId } }),
        makeProduct({ _id: { toString: () => productId2 }, sellerId: { toString: () => otherSellerId }, name: "Icons" }),
      ],
      totalCount: [{ count: 2 }],
    }]) as any;
    userRepository.findUsersByIds = (async () => [
      { _id: { toString: () => sellerId }, name: "Verified Seller" },
      { _id: { toString: () => otherSellerId }, name: "Other Seller" },
    ]) as any;
    categoryRepository.findByIds = (async () => [
      { _id: { toString: () => categoryId }, name: "Templates", slug: "templates" },
    ]) as any;
    sellerVerificationRepository.findApprovedSellerIds = (async (ids: string[]) => {
      assert.deepEqual([...ids].sort(), [sellerId, otherSellerId].sort());
      return [sellerId]; // only first seller approved
    }) as any;

    const result = await listPublicProducts({ page: 1, limit: 12, sort: "newest" } as any);
    assert.equal(result.products.length, 2);
    assert.equal(result.products[0]?.seller?.isVerified, true);
    assert.equal(result.products[1]?.seller?.isVerified, false);
    // no private verification fields exposed
    assert.equal("fullName" in (result.products[0]?.seller ?? {}), false);
    assert.equal("rejectionReason" in (result.products[0] ?? {}), false);
  } finally {
    productRepository.aggregatePublicProducts = origAgg;
    userRepository.findUsersByIds = origUsers;
    categoryRepository.findByIds = origCats;
    sellerVerificationRepository.findApprovedSellerIds = origApproved;
  }
});

test("listPublicProducts returns isVerified false when seller has no approved verification (pending/rejected/none)", async () => {
  const origAgg = productRepository.aggregatePublicProducts;
  const origUsers = userRepository.findUsersByIds;
  const origCats = categoryRepository.findByIds;
  const origApproved = sellerVerificationRepository.findApprovedSellerIds;
  try {
    productRepository.aggregatePublicProducts = (async () => [{ products: [makeProduct()], totalCount: [{ count: 1 }] }]) as any;
    userRepository.findUsersByIds = (async () => [{ _id: { toString: () => sellerId }, name: "Seller" }]) as any;
    categoryRepository.findByIds = (async () => [{ _id: { toString: () => categoryId }, name: "Templates", slug: "templates" }]) as any;
    sellerVerificationRepository.findApprovedSellerIds = (async () => []) as any; // no approved record

    const result = await listPublicProducts({ page: 1, limit: 12, sort: "newest" } as any);
    assert.equal(result.products[0]?.seller?.isVerified, false);
  } finally {
    productRepository.aggregatePublicProducts = origAgg;
    userRepository.findUsersByIds = origUsers;
    categoryRepository.findByIds = origCats;
    sellerVerificationRepository.findApprovedSellerIds = origApproved;
  }
});

test("getPublicProductById returns isVerified true for APPROVED seller and keeps response shape consistent", async () => {
  const origAgg = productRepository.aggregatePublicProducts;
  const origUsers = userRepository.findUsersByIds;
  const origCat = categoryRepository.findById;
  const origApproved = sellerVerificationRepository.findApprovedSellerIds;
  try {
    productRepository.aggregatePublicProducts = (async () => [makeProduct()]) as any;
    userRepository.findUsersByIds = (async () => [{ _id: { toString: () => sellerId }, name: "Seller" }]) as any;
    categoryRepository.findById = (async () => ({ _id: { toString: () => categoryId }, name: "Templates", slug: "templates" })) as any;
    sellerVerificationRepository.findApprovedSellerIds = (async (ids: string[]) => {
      assert.deepEqual(ids, [sellerId]);
      return [sellerId];
    }) as any;

    const detail = await getPublicProductById(productId);
    assert.equal(detail.seller?.isVerified, true);
    assert.equal(detail.id, productId);
    assert.equal("fullName" in (detail.seller ?? {}), false);
    assert.equal("reviewedBy" in (detail as unknown as Record<string, unknown>), false);
  } finally {
    productRepository.aggregatePublicProducts = origAgg;
    userRepository.findUsersByIds = origUsers;
    categoryRepository.findById = origCat;
    sellerVerificationRepository.findApprovedSellerIds = origApproved;
  }
});

test("getPublicProductById returns isVerified false for non-approved seller (pending/rejected/none)", async () => {
  const origAgg = productRepository.aggregatePublicProducts;
  const origUsers = userRepository.findUsersByIds;
  const origCat = categoryRepository.findById;
  const origApproved = sellerVerificationRepository.findApprovedSellerIds;
  try {
    productRepository.aggregatePublicProducts = (async () => [makeProduct()]) as any;
    userRepository.findUsersByIds = (async () => [{ _id: { toString: () => sellerId }, name: "Seller" }]) as any;
    categoryRepository.findById = (async () => ({ _id: { toString: () => categoryId }, name: "Templates", slug: "templates" })) as any;
    sellerVerificationRepository.findApprovedSellerIds = (async () => []) as any;

    const detail = await getPublicProductById(productId);
    assert.equal(detail.seller?.isVerified, false);
  } finally {
    productRepository.aggregatePublicProducts = origAgg;
    userRepository.findUsersByIds = origUsers;
    categoryRepository.findById = origCat;
    sellerVerificationRepository.findApprovedSellerIds = origApproved;
  }
});
