import { z } from "zod";

export const SELLER_VERIFICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type SellerVerificationStatus = (typeof SELLER_VERIFICATION_STATUSES)[number];

export function isSellerVerificationStatus(value: unknown): value is SellerVerificationStatus {
  return value === "PENDING" || value === "APPROVED" || value === "REJECTED";
}

export const SELLER_VERIFICATION_TYPES = ["INDIVIDUAL", "BUSINESS"] as const;
export type SellerVerificationType = (typeof SELLER_VERIFICATION_TYPES)[number];

export function isSellerVerificationType(value: unknown): value is SellerVerificationType {
  return value === "INDIVIDUAL" || value === "BUSINESS";
}

export interface CreateSellerVerificationInput {
  verificationType: SellerVerificationType;
  fullName: string;
  businessName?: string;
  country: string;
}

export interface SellerVerificationListFilters {
  sellerId?: string;
  status?: SellerVerificationStatus;
  page?: number;
  limit?: number;
}

export interface SellerVerificationDocument {
  _id: unknown;
  sellerId: unknown;
  status: SellerVerificationStatus;
  verificationType: SellerVerificationType;
  fullName: string;
  businessName?: string | null;
  country: string;
  reviewedBy?: unknown | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
  submittedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
