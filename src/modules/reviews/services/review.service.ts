import mongoose from "mongoose";
import { reviewRepository } from "../repositories/review.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { paymentRepository } from "../../payments/repositories/payment.repository.js";
import { productRepository } from "../../products/repositories/product.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyReviewRemoved,
  notifyReviewSubmitted,
  notifyReviewVisibilityChanged,
} from "../../notifications/services/notification.events.js";
import type { CreateReviewInput, UpdateReviewInput } from "../validations/review.validation.js";

interface ReviewRecord {
  _id: { toString(): string };
  productId: { toString(): string };
  buyerId: { toString(): string };
  orderId: { toString(): string };
  rating: number;
  comment?: string | null;
  visibilityStatus: "VISIBLE" | "HIDDEN";
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

function toReviewDto(
  review: ReviewRecord,
  reviewer?: { id: string; name: string } | null,
  product?: { id: string; name: string } | null,
) {
  return {
    id: review._id.toString(),
    productId: review.productId.toString(),
    buyerId: review.buyerId.toString(),
    orderId: review.orderId.toString(),
    rating: review.rating,
    comment: review.comment ?? null,
    visibilityStatus: review.visibilityStatus,
    reviewer: reviewer ?? null,
    product: product ?? null,
    createdAt: review.createdAt ?? null,
    updatedAt: review.updatedAt ?? null,
  };
}

async function getReviewProductInfo(productId: string): Promise<{ productName: string; sellerId: string | null }> {
  const product = await productRepository.findById(productId);
  if (!product) {
    return { productName: "Product", sellerId: null };
  }
  const record = product as unknown as { name?: string | null; sellerId?: { toString(): string } | null };
  return {
    productName: record.name ?? "Product",
    sellerId: record.sellerId ? record.sellerId.toString() : null,
  };
}

async function assertEligiblePaidPurchase(buyerId: string, productId: string, orderId: string) {
  const order = await orderRepository.findByIdAndBuyerId(orderId, buyerId);
  if (!order) {
    throw createHttpError("Eligible paid order not found for this review.", 403);
  }
  if (order.paymentStatus !== "PAID") {
    throw createHttpError("Only verified paid purchases can be reviewed.", 403);
  }
  const containsProduct = (order.items ?? []).some(
    (item) => item.productId?.toString() === productId
  );
  if (!containsProduct) {
    throw createHttpError("This order does not include the requested product.", 403);
  }
  if (!order.paymentId) {
    throw createHttpError("Order payment verification is incomplete.", 403);
  }
  const payment = await paymentRepository.findById(order.paymentId.toString());
  if (
    !payment ||
    payment.status !== "SUCCEEDED" ||
    payment.orderId.toString() !== order._id.toString() ||
    payment.buyerId.toString() !== buyerId
  ) {
    throw createHttpError("Only verified paid purchases can be reviewed.", 403);
  }
  return order;
}

export async function createReview(buyerId: string, productId: string, input: CreateReviewInput) {
  if (!isValidObjectId(productId)) throw createHttpError("Invalid product ID.", 400);
  if (!isValidObjectId(buyerId)) throw createHttpError("Authentication required.", 401);

  const product = await productRepository.findPublicById(productId);
  if (!product) {
    throw createHttpError("Product not found.", 404);
  }
  if (String((product as any).sellerId) === String(buyerId)) {
    throw createHttpError("You cannot review your own product.", 403);
  }

  await assertEligiblePaidPurchase(buyerId, productId, input.orderId);

  const existing = await reviewRepository.findByBuyerAndProduct(buyerId, productId);
  if (existing) {
    throw createHttpError("You have already reviewed this product.", 409);
  }

  try {
    const review = await reviewRepository.create({
      productId,
      buyerId,
      orderId: input.orderId,
      rating: input.rating,
      comment: input.comment ?? null,
      visibilityStatus: "VISIBLE",
    });
    const record = review as unknown as ReviewRecord;
    const productRecord = product as unknown as { name?: string | null; sellerId?: { toString(): string } | null };
    await safeNotify("review submitted notifications", () =>
      notifyReviewSubmitted({
        reviewId: record._id.toString(),
        productId,
        productName: productRecord.name ?? "Product",
        sellerId: productRecord.sellerId ? productRecord.sellerId.toString() : "",
        buyerId,
        rating: record.rating,
      })
    );
    return toReviewDto(record);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === 11000) {
      throw createHttpError("You have already reviewed this product.", 409);
    }
    throw error;
  }
}

export async function listProductReviews(productId: string, query: { page: number; limit: number }) {
  if (!isValidObjectId(productId)) throw createHttpError("Invalid product ID.", 400);

  const product = await productRepository.findPublicById(productId);
  if (!product) throw createHttpError("Product not found.", 404);

  const { reviews, total } = await reviewRepository.findByProductIdPaginated({
    productId,
    page: query.page,
    limit: query.limit,
    visibilityStatus: "VISIBLE",
  });

  const buyerIds = [...new Set((reviews as ReviewRecord[]).map((r) => r.buyerId.toString()))];
  const users = await userRepository.findUsersByIds(buyerIds);
  const userMap = new Map(users.map((u) => [u._id.toString(), { id: u._id.toString(), name: u.name }]));

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  return {
    reviews: (reviews as unknown as ReviewRecord[]).map((r) =>
      toReviewDto(r, userMap.get(r.buyerId.toString()) ?? null)
    ),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}

export async function listMyReviews(buyerId: string, query: { page: number; limit: number }) {
  if (!isValidObjectId(buyerId)) throw createHttpError("Authentication required.", 401);
  const { reviews, total } = await reviewRepository.findByBuyerIdPaginated({
    buyerId,
    page: query.page,
    limit: query.limit,
  });
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  return {
    reviews: (reviews as unknown as ReviewRecord[]).map((r) => toReviewDto(r)),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}

export async function updateMyReview(buyerId: string, reviewId: string, input: UpdateReviewInput) {
  if (!isValidObjectId(reviewId)) throw createHttpError("Invalid review ID.", 400);
  const updated = await reviewRepository.updateByIdAndBuyerId({
    reviewId,
    buyerId,
    data: {
      ...(input.rating !== undefined ? { rating: input.rating } : {}),
      ...(input.comment !== undefined ? { comment: input.comment } : {}),
    },
  });
  if (!updated) throw createHttpError("Review not found.", 404);
  return toReviewDto(updated as unknown as ReviewRecord);
}

export async function deleteMyReview(buyerId: string, reviewId: string) {
  if (!isValidObjectId(reviewId)) throw createHttpError("Invalid review ID.", 400);
  const deleted = await reviewRepository.deleteByIdAndBuyerId(reviewId, buyerId);
  if (!deleted) throw createHttpError("Review not found.", 404);
  return { id: reviewId, deleted: true };
}

export async function listSellerReviews(
  sellerId: string,
  query: { page: number; limit: number; productId?: string; rating?: number }
) {
  if (!isValidObjectId(sellerId)) throw createHttpError("Authentication required.", 401);

  let productIds: string[] = [];
  if (query.productId) {
    if (!isValidObjectId(query.productId)) throw createHttpError("Invalid product ID.", 400);
    const owned = await productRepository.findByIdForSeller(query.productId, sellerId);
    if (!owned) return { reviews: [], total: 0, currentPage: query.page, totalPages: 0, pageSize: query.limit };
    productIds = [query.productId];
  } else {
    const products = await productRepository.findAllBySeller(sellerId);
    productIds = (products as Array<{ _id: { toString(): string } }>).map((p) => p._id.toString());
  }

  const { reviews, total } = await reviewRepository.findByProductIdsPaginated({
    productIds,
    page: query.page,
    limit: query.limit,
    ...(query.rating !== undefined ? { rating: query.rating } : {}),
  });

  const buyerIds = [...new Set((reviews as ReviewRecord[]).map((r) => r.buyerId.toString()))];
  const users = await userRepository.findUsersByIds(buyerIds);
  const userMap = new Map(users.map((u) => [u._id.toString(), { id: u._id.toString(), name: u.name }]));
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  return {
    reviews: (reviews as unknown as ReviewRecord[]).map((r) => toReviewDto(r, userMap.get(r.buyerId.toString()) ?? null)),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}

export async function listAdminReviews(query: { page: number; limit: number; productId?: string; visibilityStatus?: "VISIBLE" | "HIDDEN" }) {
  if (query.productId && !isValidObjectId(query.productId)) {
    throw createHttpError("Invalid product ID.", 400);
  }
  const { reviews, total } = await reviewRepository.findAdminPaginated({
    page: query.page,
    limit: query.limit,
    ...(query.productId ? { productId: query.productId } : {}),
    ...(query.visibilityStatus ? { visibilityStatus: query.visibilityStatus } : {}),
  });
  const typed = reviews as unknown as ReviewRecord[];
  const buyerIds = [...new Set(typed.map((r) => r.buyerId.toString()))];
  const productIds = [...new Set(typed.map((r) => r.productId.toString()))];
  const [users, products] = await Promise.all([
    userRepository.findUsersByIds(buyerIds),
    productRepository.findByIds(productIds),
  ]);
  const userMap = new Map(users.map((u) => [u._id.toString(), { id: u._id.toString(), name: u.name }]));
  const productMap = new Map((products as Array<{ _id: { toString(): string }; name: string }>).map((p) => [p._id.toString(), { id: p._id.toString(), name: p.name }]));
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  return {
    reviews: typed.map((r) =>
      toReviewDto(r, userMap.get(r.buyerId.toString()) ?? null, productMap.get(r.productId.toString()) ?? null)
    ),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}

export async function setReviewVisibility(
  reviewId: string,
  visibilityStatus: "VISIBLE" | "HIDDEN",
  options: { actorUserId: string; requestId?: string | null; moderationReason?: string | null }
) {
  if (!isValidObjectId(reviewId)) throw createHttpError("Invalid review ID.", 400);
  const existing = await reviewRepository.findById(reviewId);
  if (!existing) throw createHttpError("Review not found.", 404);
  const before = existing.visibilityStatus;
  const review = await reviewRepository.updateVisibilityById(reviewId, visibilityStatus);
  if (!review) throw createHttpError("Review not found.", 404);

  await recordAdminAudit({
    actorUserId: options.actorUserId,
    action: "REVIEW_VISIBILITY_CHANGED",
    targetType: "REVIEW",
    targetId: reviewId,
    summary: {
      before: { visibilityStatus: before },
      after: { visibilityStatus },
    },
    reason: options.moderationReason ?? null,
    requestId: options.requestId ?? null,
  });

  if (before !== visibilityStatus) {
    const record = review as unknown as ReviewRecord;
    await safeNotify("review visibility notifications", async () => {
      const info = await getReviewProductInfo(record.productId.toString());
      await notifyReviewVisibilityChanged({
        reviewId,
        productId: record.productId.toString(),
        productName: info.productName,
        sellerId: info.sellerId,
        buyerId: record.buyerId.toString(),
        visibilityStatus,
        actorAdminId: options.actorUserId,
        moderationReason: options.moderationReason ?? null,
        changedAt: record.updatedAt ?? new Date(),
      });
    });
  }

  return toReviewDto(review as unknown as ReviewRecord);
}

export async function adminDeleteReview(
  reviewId: string,
  options: { actorUserId: string; requestId?: string | null; reason: string }
) {
  if (!isValidObjectId(reviewId)) throw createHttpError("Invalid review ID.", 400);
  const reason = options.reason.trim();
  if (!reason) throw createHttpError("Moderation reason is required.", 400);

  const existing = await reviewRepository.findById(reviewId);
  if (!existing) throw createHttpError("Review not found.", 404);

  const deleted = await reviewRepository.deleteById(reviewId);
  if (!deleted) throw createHttpError("Review not found.", 404);

  await recordAdminAudit({
    actorUserId: options.actorUserId,
    action: "REVIEW_REMOVED",
    targetType: "REVIEW",
    targetId: reviewId,
    summary: {
      before: { visibilityStatus: existing.visibilityStatus, rating: existing.rating, productId: String(existing.productId) },
      after: { deleted: true },
    },
    reason,
    requestId: options.requestId ?? null,
  });

  await safeNotify("review removed notifications", async () => {
    const info = await getReviewProductInfo(existing.productId.toString());
    await notifyReviewRemoved({
      reviewId,
      productId: existing.productId.toString(),
      productName: info.productName,
      sellerId: info.sellerId,
      buyerId: existing.buyerId.toString(),
      actorAdminId: options.actorUserId,
      reason,
    });
  });

  return { id: reviewId, deleted: true };
}
