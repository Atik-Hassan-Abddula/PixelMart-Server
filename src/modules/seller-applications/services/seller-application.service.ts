import mongoose from "mongoose";
import { sellerApplicationRepository } from "../repositories/seller-application.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifySellerApplicationApproved,
  notifySellerApplicationRejected,
  notifySellerApplicationSubmitted,
} from "../../notifications/services/notification.events.js";
import {
  isStoredUserRole,
  normalizeUserRole,
} from "../../users/types/roles.js";
import {
  isSellerApplicationStatus,
  type SellerApplicationStatus,
} from "../types/seller-application-status.js";
import type { CreateSellerApplicationInput } from "../validations/seller-application.validation.js";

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

interface SafeUserInfo {
  id: string;
  name: string;
  email: string;
}

interface ApplicationRecord {
  _id: { toString(): string };
  applicantId: { toString(): string };
  storeName: string;
  storeDescription: string;
  status: unknown;
  reviewedBy?: { toString(): string } | null;
  reviewedAt?: Date | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface SellerApplicationDto {
  id: string;
  storeName: string;
  storeDescription: string;
  status: SellerApplicationStatus;
  reviewedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AdminSellerApplicationDto extends SellerApplicationDto {
  applicantId: string;
  applicant: SafeUserInfo | null;
  reviewedBy: SafeUserInfo | null;
}

function toSellerApplicationDto(
  application: ApplicationRecord
): SellerApplicationDto {
  if (!isSellerApplicationStatus(application.status)) {
    throw new Error("Invalid seller application status.");
  }

  return {
    id: application._id.toString(),
    storeName: application.storeName,
    storeDescription: application.storeDescription,
    status: application.status,
    reviewedAt: application.reviewedAt ?? null,
    createdAt: application.createdAt ?? null,
    updatedAt: application.updatedAt ?? null,
  };
}

async function getSafeUsersByIds(
  userIds: string[]
): Promise<Map<string, SafeUserInfo>> {
  const validIds = [
    ...new Set(userIds.filter((id) => mongoose.isValidObjectId(id))),
  ];

  if (validIds.length === 0) {
    return new Map();
  }

  const users = await userRepository.findUsersByIds(validIds);
  const usersById = new Map<string, SafeUserInfo>();

  for (const user of users) {
    const id = user._id.toString();
    usersById.set(id, {
      id,
      name: user.name,
      email: user.email,
    });
  }

  return usersById;
}

async function toAdminApplicationDtos(
  applications: ApplicationRecord[]
): Promise<AdminSellerApplicationDto[]> {
  const userIds: string[] = [];

  for (const application of applications) {
    userIds.push(application.applicantId.toString());
    if (application.reviewedBy) {
      userIds.push(application.reviewedBy.toString());
    }
  }

  const usersById = await getSafeUsersByIds(userIds);

  return applications.map((application) => {
    const base = toSellerApplicationDto(application);
    const applicantId = application.applicantId.toString();
    const reviewerId = application.reviewedBy
      ? application.reviewedBy.toString()
      : null;

    return {
      ...base,
      applicantId,
      applicant: usersById.get(applicantId) ?? null,
      reviewedBy: reviewerId ? usersById.get(reviewerId) ?? null : null,
    };
  });
}

async function toAdminApplicationDto(
  application: ApplicationRecord
): Promise<AdminSellerApplicationDto> {
  const [dto] = await toAdminApplicationDtos([application]);

  if (!dto) {
    throw new Error("Failed to serialize seller application.");
  }

  return dto;
}

export async function submitSellerApplication(
  applicantId: string,
  input: CreateSellerApplicationInput
): Promise<SellerApplicationDto> {
  const applicant = await userRepository.findUserById(applicantId);

  if (!applicant) {
    throw createHttpError("Applicant account not found.", 404);
  }

  if (
    !isStoredUserRole(applicant.role) ||
    normalizeUserRole(applicant.role) !== "BUYER"
  ) {
    throw createHttpError(
      "Only BUYER accounts can submit a seller application.",
      403
    );
  }

  const pendingApplication =
    await sellerApplicationRepository.findPendingByApplicantId(applicantId);

  if (pendingApplication) {
    throw createHttpError(
      "You already have a pending seller application.",
      409
    );
  }

  try {
    const application = await sellerApplicationRepository.create({
      applicantId,
      storeName: input.storeName,
      storeDescription: input.storeDescription,
    });

    await safeNotify("seller application submitted notifications", () =>
      notifySellerApplicationSubmitted({
        applicationId: application._id.toString(),
        applicantId,
        storeName: application.storeName,
      })
    );

    return toSellerApplicationDto(application);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw createHttpError(
        "You already have a pending seller application.",
        409
      );
    }

    throw error;
  }
}

export async function getMySellerApplication(
  applicantId: string
): Promise<SellerApplicationDto> {
  const application =
    await sellerApplicationRepository.findLatestByApplicantId(applicantId);

  if (!application) {
    throw createHttpError("Seller application not found.", 404);
  }

  return toSellerApplicationDto(application);
}

export async function listSellerApplications(): Promise<
  AdminSellerApplicationDto[]
> {
  const applications = await sellerApplicationRepository.findAll();
  return toAdminApplicationDtos(applications);
}

async function recoveryApprovedApplication(
  application: ApplicationRecord,
  actorUserId: string,
  requestId?: string | null
): Promise<AdminSellerApplicationDto> {
  // An APPROVED application whose applicant is still a BUYER can only result
  // from an interrupted approval (for example, a process crash between writes).
  // The role promotion is completed before any further approval is rejected.
  const applicantId = application.applicantId.toString();
  const applicant = await userRepository.findUserById(applicantId);

  if (!applicant) {
    throw createHttpError("Only pending applications can be approved.", 409);
  }

  if (!isStoredUserRole(applicant.role)) {
    throw new Error("Invalid user role.");
  }

  if (normalizeUserRole(applicant.role) !== "BUYER") {
    throw createHttpError("Only pending applications can be approved.", 409);
  }

  const promoted = await userRepository.promoteBuyerToSeller(applicantId);

  if (!promoted) {
    const latestApplicant = await userRepository.findUserById(applicantId);

    if (
      !latestApplicant ||
      !isStoredUserRole(latestApplicant.role) ||
      normalizeUserRole(latestApplicant.role) !== "SELLER"
    ) {
      throw createHttpError(
        "Applicant account could not be promoted to seller.",
        409
      );
    }
  }

  await recordAdminAudit({
    actorUserId,
    action: "SELLER_APPLICATION_APPROVED",
    targetType: "SELLER_APPLICATION",
    targetId: application._id.toString(),
    summary: {
      before: { status: "APPROVED", applicantRole: "BUYER" },
      after: { status: "APPROVED", applicantRole: "SELLER", recovery: true },
    },
    requestId: requestId ?? null,
  });

  await safeNotify("seller application approved notifications", () =>
    notifySellerApplicationApproved({
      applicationId: application._id.toString(),
      applicantId,
      storeName: application.storeName,
      actorAdminId: actorUserId,
    })
  );

  return toAdminApplicationDto(application);
}

export async function approveSellerApplication(
  applicationId: string,
  reviewerId: string,
  options?: { requestId?: string | null }
): Promise<AdminSellerApplicationDto> {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError("Invalid application ID.", 400);
  }

  const existing = await sellerApplicationRepository.findById(applicationId);

  if (!existing) {
    throw createHttpError("Seller application not found.", 404);
  }

  if (!isSellerApplicationStatus(existing.status)) {
    throw new Error("Invalid seller application status.");
  }

  if (existing.status === "REJECTED") {
    throw createHttpError("Only pending applications can be approved.", 409);
  }

  if (existing.status === "APPROVED") {
    return recoveryApprovedApplication(existing, reviewerId, options?.requestId ?? null);
  }

  const applicantId = existing.applicantId.toString();
  const applicant = await userRepository.findUserById(applicantId);

  if (!applicant) {
    throw createHttpError("Applicant account not found.", 404);
  }

  if (!isStoredUserRole(applicant.role)) {
    throw new Error("Invalid user role.");
  }

  if (normalizeUserRole(applicant.role) === "ADMIN") {
    throw createHttpError(
      "Applicant account cannot be promoted to seller.",
      409
    );
  }

  const reviewedAt = new Date();

  // Atomic PENDING -> APPROVED transition; only one concurrent review can win.
  const approved = await sellerApplicationRepository.approvePendingById(
    applicationId,
    reviewerId,
    reviewedAt
  );

  if (!approved) {
    const current = await sellerApplicationRepository.findById(applicationId);

    if (!current) {
      throw createHttpError("Seller application not found.", 404);
    }

    throw createHttpError("Only pending applications can be approved.", 409);
  }

  try {
    // Conditional BUYER -> SELLER promotion (legacy USER is also a buyer).
    const promoted = await userRepository.promoteBuyerToSeller(applicantId);

    if (!promoted) {
      const latestApplicant = await userRepository.findUserById(applicantId);

      if (!latestApplicant) {
        throw createHttpError("Applicant account not found.", 404);
      }

      if (!isStoredUserRole(latestApplicant.role)) {
        throw new Error("Invalid user role.");
      }

      if (normalizeUserRole(latestApplicant.role) !== "SELLER") {
        throw createHttpError(
          "Applicant account cannot be promoted to seller.",
          409
        );
      }
    }
  } catch (error) {
    // No transaction support is assumed: compensate by reverting this exact
    // approval transition if the applicant role update fails.
    try {
      const reverted = await sellerApplicationRepository.revertApprovedToPending(
        applicationId,
        reviewerId,
        reviewedAt
      );

      if (!reverted) {
        console.error(
          "Seller application approval rollback did not match a record; manual reconciliation may be required.",
          { applicationId }
        );
      }
    } catch (rollbackError) {
      console.error(
        "Failed to roll back seller application approval.",
        rollbackError
      );
    }

    throw error;
  }

  await recordAdminAudit({
    actorUserId: reviewerId,
    action: "SELLER_APPLICATION_APPROVED",
    targetType: "SELLER_APPLICATION",
    targetId: applicationId,
    summary: {
      before: { status: "PENDING", applicantRole: normalizeUserRole(applicant.role) },
      after: { status: "APPROVED", applicantRole: "SELLER" },
    },
    requestId: options?.requestId ?? null,
  });

  await safeNotify("seller application approved notifications", () =>
    notifySellerApplicationApproved({
      applicationId,
      applicantId,
      storeName: approved.storeName,
      actorAdminId: reviewerId,
    })
  );

  return toAdminApplicationDto(approved);
}

export async function rejectSellerApplication(
  applicationId: string,
  reviewerId: string,
  options?: { requestId?: string | null }
): Promise<AdminSellerApplicationDto> {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError("Invalid application ID.", 400);
  }

  const reviewedAt = new Date();

  // Atomic PENDING -> REJECTED transition; role is intentionally unchanged.
  const rejected = await sellerApplicationRepository.rejectPendingById(
    applicationId,
    reviewerId,
    reviewedAt
  );

  if (!rejected) {
    const existing = await sellerApplicationRepository.findById(applicationId);

    if (!existing) {
      throw createHttpError("Seller application not found.", 404);
    }

    throw createHttpError("Only pending applications can be rejected.", 409);
  }

  await recordAdminAudit({
    actorUserId: reviewerId,
    action: "SELLER_APPLICATION_REJECTED",
    targetType: "SELLER_APPLICATION",
    targetId: applicationId,
    summary: {
      before: { status: "PENDING" },
      after: { status: "REJECTED" },
    },
    requestId: options?.requestId ?? null,
  });

  await safeNotify("seller application rejected notifications", () =>
    notifySellerApplicationRejected({
      applicationId,
      applicantId: rejected.applicantId.toString(),
      storeName: rejected.storeName,
      actorAdminId: reviewerId,
    })
  );

  return toAdminApplicationDto(rejected);
}
