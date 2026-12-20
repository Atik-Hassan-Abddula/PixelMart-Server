import mongoose from "mongoose";
import { Review } from "../models/review.model.js";
import type { ReviewVisibilityStatus } from "../types/review-status.js";

export interface ReviewCreateData {
  productId: string;
  buyerId: string;
  orderId: string;
  rating: number;
  comment?: string | null;
  visibilityStatus?: ReviewVisibilityStatus;
}

export interface ReviewUpdateData {
  rating?: number;
  comment?: string | null;
}

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

export const reviewRepository = {
  async create(data: ReviewCreateData) {
    return Review.create({
      productId: data.productId,
      buyerId: data.buyerId,
      orderId: data.orderId,
      rating: data.rating,
      comment: data.comment ?? null,
      visibilityStatus: data.visibilityStatus ?? "VISIBLE",
    });
  },

  async findById(reviewId: string) {
    if (!isValidObjectId(reviewId)) return null;
    return Review.findById(reviewId);
  },

  async findByBuyerAndProduct(buyerId: string, productId: string) {
    if (!isValidObjectId(buyerId) || !isValidObjectId(productId)) return null;
    return Review.findOne({ buyerId, productId });
  },

  async findByProductIdPaginated(options: {
    productId: string;
    page: number;
    limit: number;
    visibilityStatus?: ReviewVisibilityStatus;
  }) {
    if (!isValidObjectId(options.productId)) {
      return { reviews: [], total: 0 };
    }

    const filter: Record<string, unknown> = { productId: options.productId };
    if (options.visibilityStatus) {
      filter.visibilityStatus = options.visibilityStatus;
    }

    const skip = (options.page - 1) * options.limit;
    const [reviews, total] = await Promise.all([
      Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Review.countDocuments(filter),
    ]);

    return { reviews, total };
  },

  async findByBuyerIdPaginated(options: {
    buyerId: string;
    page: number;
    limit: number;
  }) {
    if (!isValidObjectId(options.buyerId)) {
      return { reviews: [], total: 0 };
    }

    const filter = { buyerId: options.buyerId };
    const skip = (options.page - 1) * options.limit;
    const [reviews, total] = await Promise.all([
      Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Review.countDocuments(filter),
    ]);

    return { reviews, total };
  },

  async findByOrderId(orderId: string) {
    if (!isValidObjectId(orderId)) return [];
    return Review.find({ orderId }).sort({ createdAt: -1, _id: -1 }).lean();
  },

  async updateByIdAndBuyerId(options: {
    reviewId: string;
    buyerId: string;
    data: ReviewUpdateData;
  }) {
    if (!isValidObjectId(options.reviewId) || !isValidObjectId(options.buyerId)) {
      return null;
    }

    const update: Record<string, unknown> = {};
    if (options.data.rating !== undefined) update.rating = options.data.rating;
    if (options.data.comment !== undefined) update.comment = options.data.comment;

    if (Object.keys(update).length === 0) {
      return Review.findOne({ _id: options.reviewId, buyerId: options.buyerId });
    }

    return Review.findOneAndUpdate(
      { _id: options.reviewId, buyerId: options.buyerId },
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  async deleteByIdAndBuyerId(reviewId: string, buyerId: string) {
    if (!isValidObjectId(reviewId) || !isValidObjectId(buyerId)) return null;
    return Review.findOneAndDelete({ _id: reviewId, buyerId });
  },

  async deleteById(reviewId: string) {
    if (!isValidObjectId(reviewId)) return null;
    return Review.findByIdAndDelete(reviewId);
  },

  async findVisibleByProductId(productId: string) {
    if (!isValidObjectId(productId)) return [];
    return Review.find({ productId, visibilityStatus: "VISIBLE" })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
  },

  async findAdminPaginated(options: {
    page: number;
    limit: number;
    productId?: string;
    visibilityStatus?: ReviewVisibilityStatus;
  }) {
    const filter: Record<string, unknown> = {};
    if (options.productId && isValidObjectId(options.productId)) {
      filter.productId = options.productId;
    }
    if (options.visibilityStatus) {
      filter.visibilityStatus = options.visibilityStatus;
    }
    const skip = (options.page - 1) * options.limit;
    const [reviews, total] = await Promise.all([
      Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Review.countDocuments(filter),
    ]);
    return { reviews, total };
  },

  async updateVisibilityById(reviewId: string, visibilityStatus: ReviewVisibilityStatus) {
    if (!isValidObjectId(reviewId)) return null;
    return Review.findByIdAndUpdate(
      reviewId,
      { $set: { visibilityStatus } },
      { new: true, runValidators: true }
    );
  },

  async aggregateRatingSummaryByProductIds(productIds: string[]) {
    const validIds = productIds.filter((id) => isValidObjectId(id));
    if (validIds.length === 0) return [];

    return Review.aggregate([
      {
        $match: {
          productId: { $in: validIds.map((id) => new mongoose.Types.ObjectId(id)) },
          visibilityStatus: "VISIBLE",
        },
      },
      {
        $group: {
          _id: "$productId",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]);
  },

  async findByProductIdsPaginated(options: {
    productIds: string[];
    page: number;
    limit: number;
    rating?: number;
  }) {
    const validIds = options.productIds.filter((id) => isValidObjectId(id));
    if (validIds.length === 0) return { reviews: [], total: 0 };
    const filter: Record<string, unknown> = {
      productId: { $in: validIds.map((id) => new mongoose.Types.ObjectId(id)) },
      visibilityStatus: "VISIBLE",
    };
    if (options.rating !== undefined) filter.rating = options.rating;
    const skip = (options.page - 1) * options.limit;
    const [reviews, total] = await Promise.all([
      Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Review.countDocuments(filter),
    ]);
    return { reviews, total };
  },
};
