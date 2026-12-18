import { SellerApplication } from "../models/seller-application.model.js";

export const sellerApplicationRepository = {
  async create(data: {
    applicantId: string;
    storeName: string;
    storeDescription: string;
  }) {
    return SellerApplication.create({
      applicantId: data.applicantId,
      storeName: data.storeName,
      storeDescription: data.storeDescription,
      status: "PENDING",
    });
  },

  async findPendingByApplicantId(applicantId: string) {
    return SellerApplication.findOne({
      applicantId,
      status: "PENDING",
    });
  },

  async findLatestByApplicantId(applicantId: string) {
    return SellerApplication.findOne({ applicantId }).sort({
      createdAt: -1,
      _id: -1,
    });
  },

  async findById(applicationId: string) {
    return SellerApplication.findById(applicationId);
  },

  async findAll() {
    return SellerApplication.find()
      .sort({ createdAt: -1, _id: -1 })
      .lean();
  },

  async approvePendingById(
    applicationId: string,
    reviewerId: string,
    reviewedAt: Date
  ) {
    return SellerApplication.findOneAndUpdate(
      { _id: applicationId, status: "PENDING" },
      {
        $set: {
          status: "APPROVED",
          reviewedBy: reviewerId,
          reviewedAt,
        },
      },
      { new: true }
    );
  },

  async rejectPendingById(
    applicationId: string,
    reviewerId: string,
    reviewedAt: Date
  ) {
    return SellerApplication.findOneAndUpdate(
      { _id: applicationId, status: "PENDING" },
      {
        $set: {
          status: "REJECTED",
          reviewedBy: reviewerId,
          reviewedAt,
        },
      },
      { new: true }
    );
  },

  async revertApprovedToPending(
    applicationId: string,
    reviewerId: string,
    reviewedAt: Date
  ) {
    return SellerApplication.findOneAndUpdate(
      {
        _id: applicationId,
        status: "APPROVED",
        reviewedBy: reviewerId,
        reviewedAt,
      },
      {
        $set: { status: "PENDING" },
        $unset: { reviewedBy: "", reviewedAt: "" },
      },
      { new: true }
    );
  },
};
