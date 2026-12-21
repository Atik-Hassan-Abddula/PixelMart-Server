import mongoose from "mongoose";
import { SellerVerification } from "../models/seller-verification.model.js";
import type {
  CreateSellerVerificationInput,
  SellerVerificationListFilters,
  SellerVerificationStatus,
} from "../types/seller-verification.types.js";

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

export interface SellerVerificationCreateData extends CreateSellerVerificationInput {
  sellerId: string;
  submittedAt?: Date;
}

export interface SellerVerificationStatusTransitionInput {
  verificationId: string;
  expectedStatus: SellerVerificationStatus;
  nextStatus: SellerVerificationStatus;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
}

export const sellerVerificationRepository = {
  async create(data: SellerVerificationCreateData) {
    if (!isValidObjectId(data.sellerId)) {
      throw Object.assign(new Error("Invalid seller ID."), { statusCode: 400 });
    }

    return SellerVerification.create({
      sellerId: data.sellerId,
      status: "PENDING",
      verificationType: data.verificationType,
      fullName: data.fullName,
      businessName: data.businessName ?? null,
      country: data.country,
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: null,
      submittedAt: data.submittedAt ?? new Date(),
    });
  },

  async findLatestBySellerId(sellerId: string) {
    if (!isValidObjectId(sellerId)) return null;
    return SellerVerification.findOne({ sellerId }).sort({ createdAt: -1, _id: -1 });
  },

  async findById(verificationId: string) {
    if (!isValidObjectId(verificationId)) return null;
    return SellerVerification.findById(verificationId);
  },

  async findByIdAndStatus(verificationId: string, status: SellerVerificationStatus) {
    if (!isValidObjectId(verificationId)) return null;
    return SellerVerification.findOne({ _id: verificationId, status });
  },

  async list(filters: SellerVerificationListFilters = {}) {
    const page = Number.isInteger(filters.page) && (filters.page ?? 0) > 0 ? (filters.page as number) : 1;
    const limit =
      Number.isInteger(filters.limit) && (filters.limit ?? 0) > 0 ? Math.min(filters.limit as number, 100) : 20;
    const skip = (page - 1) * limit;

    const query: Record<string, unknown> = {};
    if (filters.status) query.status = filters.status;
    if (filters.sellerId) {
      if (!isValidObjectId(filters.sellerId)) {
        return { items: [], total: 0, page, limit, totalPages: 0 };
      }
      query.sellerId = filters.sellerId;
    }

    const [items, total] = await Promise.all([
      SellerVerification.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      SellerVerification.countDocuments(query),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  },

  async transitionStatus(input: SellerVerificationStatusTransitionInput) {
    if (!isValidObjectId(input.verificationId)) return null;
    if (input.reviewedBy !== undefined && input.reviewedBy !== null && !isValidObjectId(input.reviewedBy)) {
      throw Object.assign(new Error("Invalid reviewer ID."), { statusCode: 400 });
    }

    const update: Record<string, unknown> = { status: input.nextStatus };
    if (input.reviewedBy !== undefined) update.reviewedBy = input.reviewedBy;
    if (input.reviewedAt !== undefined) update.reviewedAt = input.reviewedAt;
    if (input.rejectionReason !== undefined) update.rejectionReason = input.rejectionReason;

    return SellerVerification.findOneAndUpdate(
      { _id: input.verificationId, status: input.expectedStatus },
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  async findApprovedSellerIds(sellerIds: string[]): Promise<string[]> {
    const validIds = [...new Set(sellerIds.filter((id) => isValidObjectId(id)))];
    if (validIds.length === 0) return [];
    const rows = await SellerVerification.find(
      { sellerId: { $in: validIds }, status: "APPROVED" },
      { _id: 0, sellerId: 1 }
    ).lean();
    return rows.map((row) => String((row as { sellerId: unknown }).sellerId));
  },
};
