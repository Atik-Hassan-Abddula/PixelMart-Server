import mongoose from "mongoose";
import { sellerVerificationRepository } from "../repositories/seller-verification.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyVerificationApproved,
  notifyVerificationRejected,
  notifyVerificationSubmitted,
} from "../../notifications/services/notification.events.js";
import {
  isSellerVerificationStatus,
  type CreateSellerVerificationInput,
  type SellerVerificationListFilters,
  type SellerVerificationStatus,
} from "../types/seller-verification.types.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

interface VerificationRecord {
  _id: { toString(): string };
  sellerId: { toString(): string };
  status: unknown;
  verificationType: "INDIVIDUAL" | "BUSINESS";
  fullName: string;
  businessName?: string | null;
  country: string;
  reviewedBy?: { toString(): string } | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
  submittedAt?: Date | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

interface SafeUserInfo {
  id: string;
  name: string;
  email: string;
}

export interface SellerVerificationDto {
  id: string;
  status: SellerVerificationStatus;
  verificationType: "INDIVIDUAL" | "BUSINESS";
  fullName: string;
  businessName: string | null;
  country: string;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface MySellerVerificationResponse {
  status: SellerVerificationStatus | "NOT_SUBMITTED";
  verification: SellerVerificationDto | null;
}

export interface AdminSellerVerificationDto extends SellerVerificationDto {
  sellerId: string;
  seller: SafeUserInfo | null;
  reviewedBy: SafeUserInfo | null;
}

function toDto(record: VerificationRecord): SellerVerificationDto {
  if (!isSellerVerificationStatus(record.status)) {
    throw new Error("Invalid seller verification status.");
  }

  return {
    id: record._id.toString(),
    status: record.status,
    verificationType: record.verificationType,
    fullName: record.fullName,
    businessName: record.businessName ?? null,
    country: record.country,
    submittedAt: record.submittedAt ?? null,
    reviewedAt: record.reviewedAt ?? null,
    rejectionReason: record.status === "REJECTED" ? (record.rejectionReason ?? null) : null,
    createdAt: record.createdAt ?? null,
    updatedAt: record.updatedAt ?? null,
  };
}

async function getSafeUsersByIds(userIds: string[]): Promise<Map<string, SafeUserInfo>> {
  const validIds = [...new Set(userIds.filter((id) => mongoose.isValidObjectId(id)))];
  if (validIds.length === 0) return new Map();
  const users = await userRepository.findUsersByIds(validIds);
  const map = new Map<string, SafeUserInfo>();
  for (const user of users) {
    const id = user._id.toString();
    map.set(id, { id, name: user.name, email: user.email });
  }
  return map;
}

async function toAdminDto(record: VerificationRecord): Promise<AdminSellerVerificationDto> {
  const userIds = [record.sellerId.toString()];
  if (record.reviewedBy) userIds.push(record.reviewedBy.toString());
  const usersById = await getSafeUsersByIds(userIds);
  const reviewerId = record.reviewedBy ? record.reviewedBy.toString() : null;
  return {
    ...toDto(record),
    sellerId: record.sellerId.toString(),
    seller: usersById.get(record.sellerId.toString()) ?? null,
    reviewedBy: reviewerId ? (usersById.get(reviewerId) ?? null) : null,
  };
}

async function toAdminDtos(records: VerificationRecord[]): Promise<AdminSellerVerificationDto[]> {
  const userIds: string[] = [];
  for (const record of records) {
    userIds.push(record.sellerId.toString());
    if (record.reviewedBy) userIds.push(record.reviewedBy.toString());
  }
  const usersById = await getSafeUsersByIds(userIds);
  return records.map((record) => {
    const reviewerId = record.reviewedBy ? record.reviewedBy.toString() : null;
    return {
      ...toDto(record),
      sellerId: record.sellerId.toString(),
      seller: usersById.get(record.sellerId.toString()) ?? null,
      reviewedBy: reviewerId ? (usersById.get(reviewerId) ?? null) : null,
    };
  });
}

function assertObjectId(value: string, message: string): void {
  if (!mongoose.isValidObjectId(value)) {
    throw createHttpError(message, 400);
  }
}

export async function submitSellerVerification(
  sellerId: string,
  input: CreateSellerVerificationInput
): Promise<SellerVerificationDto> {
  const latest = (await sellerVerificationRepository.findLatestBySellerId(sellerId)) as VerificationRecord | null;

  if (latest && isSellerVerificationStatus(latest.status)) {
    if (latest.status === "PENDING") {
      throw createHttpError("You already have a pending seller verification request.", 409);
    }
    if (latest.status === "APPROVED") {
      throw createHttpError("Your seller verification is already approved.", 409);
    }
    // REJECTED: allow a new request.
  }

  try {
    const created = (await sellerVerificationRepository.create({
      sellerId,
      verificationType: input.verificationType,
      fullName: input.fullName,
      country: input.country,
      ...(input.businessName ? { businessName: input.businessName } : {}),
    })) as unknown as VerificationRecord;

    await safeNotify("verification submitted notifications", () =>
      notifyVerificationSubmitted({
        verificationId: created._id.toString(),
        sellerId,
      })
    );

    return toDto(created);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw createHttpError("You already have a pending seller verification request.", 409);
    }
    throw error;
  }
}

export async function getMySellerVerification(sellerId: string): Promise<MySellerVerificationResponse> {
  const latest = (await sellerVerificationRepository.findLatestBySellerId(sellerId)) as VerificationRecord | null;

  if (!latest) {
    return { status: "NOT_SUBMITTED", verification: null };
  }

  return {
    status: isSellerVerificationStatus(latest.status) ? latest.status : "NOT_SUBMITTED",
    verification: toDto(latest),
  };
}

export async function listSellerVerificationsAdmin(filters: SellerVerificationListFilters) {
  const result = await sellerVerificationRepository.list(filters);
  return {
    ...result,
    items: await toAdminDtos(result.items as unknown as VerificationRecord[]),
  };
}

export async function getSellerVerificationByIdAdmin(verificationId: string): Promise<AdminSellerVerificationDto> {
  assertObjectId(verificationId, "Invalid verification ID.");
  const record = (await sellerVerificationRepository.findById(verificationId)) as VerificationRecord | null;
  if (!record) {
    throw createHttpError("Seller verification request not found.", 404);
  }
  return toAdminDto(record);
}

export async function approveSellerVerificationAdmin(
  verificationId: string,
  reviewerId: string,
  options?: { requestId?: string | null }
): Promise<AdminSellerVerificationDto> {
  assertObjectId(verificationId, "Invalid verification ID.");

  const existing = (await sellerVerificationRepository.findById(verificationId)) as VerificationRecord | null;
  if (!existing) {
    throw createHttpError("Seller verification request not found.", 404);
  }
  if (!isSellerVerificationStatus(existing.status) || existing.status !== "PENDING") {
    throw createHttpError("Only pending seller verification requests can be approved.", 409);
  }

  const reviewedAt = new Date();
  const updated = (await sellerVerificationRepository.transitionStatus({
    verificationId,
    expectedStatus: "PENDING",
    nextStatus: "APPROVED",
    reviewedBy: reviewerId,
    reviewedAt,
    rejectionReason: null,
  })) as VerificationRecord | null;

  if (!updated) {
    const current = (await sellerVerificationRepository.findById(verificationId)) as VerificationRecord | null;
    if (!current) throw createHttpError("Seller verification request not found.", 404);
    throw createHttpError("Only pending seller verification requests can be approved.", 409);
  }

  await recordAdminAudit({
    actorUserId: reviewerId,
    action: "SELLER_VERIFICATION_APPROVED",
    targetType: "SELLER_VERIFICATION",
    targetId: verificationId,
    summary: {
      before: { status: "PENDING", sellerId: existing.sellerId.toString() },
      after: { status: "APPROVED", sellerId: existing.sellerId.toString() },
    },
    requestId: options?.requestId ?? null,
  });

  await safeNotify("verification approved notifications", () =>
    notifyVerificationApproved({
      verificationId,
      sellerId: existing.sellerId.toString(),
      actorAdminId: reviewerId,
    })
  );

  return toAdminDto(updated);
}

export async function rejectSellerVerificationAdmin(
  verificationId: string,
  reviewerId: string,
  reason: string,
  options?: { requestId?: string | null }
): Promise<AdminSellerVerificationDto> {
  assertObjectId(verificationId, "Invalid verification ID.");
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw createHttpError("Rejection reason is required.", 400);
  }
  if (trimmedReason.length > 500) {
    throw createHttpError("Rejection reason cannot exceed 500 characters.", 400);
  }

  const existing = (await sellerVerificationRepository.findById(verificationId)) as VerificationRecord | null;
  if (!existing) {
    throw createHttpError("Seller verification request not found.", 404);
  }
  if (!isSellerVerificationStatus(existing.status) || existing.status !== "PENDING") {
    throw createHttpError("Only pending seller verification requests can be rejected.", 409);
  }

  const reviewedAt = new Date();
  const updated = (await sellerVerificationRepository.transitionStatus({
    verificationId,
    expectedStatus: "PENDING",
    nextStatus: "REJECTED",
    reviewedBy: reviewerId,
    reviewedAt,
    rejectionReason: trimmedReason,
  })) as VerificationRecord | null;

  if (!updated) {
    const current = (await sellerVerificationRepository.findById(verificationId)) as VerificationRecord | null;
    if (!current) throw createHttpError("Seller verification request not found.", 404);
    throw createHttpError("Only pending seller verification requests can be rejected.", 409);
  }

  await recordAdminAudit({
    actorUserId: reviewerId,
    action: "SELLER_VERIFICATION_REJECTED",
    targetType: "SELLER_VERIFICATION",
    targetId: verificationId,
    summary: {
      before: { status: "PENDING", sellerId: existing.sellerId.toString() },
      after: { status: "REJECTED", sellerId: existing.sellerId.toString() },
    },
    reason: trimmedReason,
    requestId: options?.requestId ?? null,
  });

  await safeNotify("verification rejected notifications", () =>
    notifyVerificationRejected({
      verificationId,
      sellerId: existing.sellerId.toString(),
      actorAdminId: reviewerId,
      reason: trimmedReason,
    })
  );

  return toAdminDto(updated);
}
