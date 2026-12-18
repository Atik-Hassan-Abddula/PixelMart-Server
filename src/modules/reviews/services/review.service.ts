import mongoose from "mongoose";
import { reviewRepository } from "../repositories/review.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { paymentRepository } from "../../payments/repositories/payment.repository.js";
import { productRepository } from "../../products/repositories/product.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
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

function toReviewDto(review: ReviewRecord, reviewer?: { id: string; name: string } | null) {
  return {
    id: review._id.toString(),
    productId: review.productId.toString(),
    buyerId: review.buyerId.toString(),
    orderId: review.orderId.toString(),
    rating: review.rating,
    comment: review.comment ?? null,
    visibilityStatus: review.visibilityStatus,
    reviewer: reviewer ?? null,
    createdAt: review.createdAt ?? null,
    updatedAt: review.updatedAt ?? null,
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
    return toReviewDto(review as unknown as ReviewRecord);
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

export async function setReviewVisibility(reviewId: string, visibilityStatus: "VISIBLE" | "HIDDEN") {
  if (!isValidObjectId(reviewId)) throw createHttpError("Invalid review ID.", 400);
  const review = await reviewRepository.updateVisibilityById(reviewId, visibilityStatus);
  if (!review) throw createHttpError("Review not found.", 404);
  return toReviewDto(review as unknown as ReviewRecord);
}
