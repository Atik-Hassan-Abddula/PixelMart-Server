import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ADMIN_AUDIT_ACTIONS, ADMIN_AUDIT_TARGET_TYPES } from "../types/admin-audit.types.js";

const adminAuditLogSchema = new Schema(
  {
    actorUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: [...ADMIN_AUDIT_ACTIONS],
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: [...ADMIN_AUDIT_TARGET_TYPES],
      required: true,
      index: true,
    },
    targetId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      index: true,
    },
    summary: {
      type: Schema.Types.Mixed,
      required: false,
      default: null,
    },
    reason: {
      type: String,
      required: false,
      trim: true,
      maxlength: 500,
      default: null,
    },
    requestId: {
      type: String,
      required: false,
      trim: true,
      maxlength: 128,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

adminAuditLogSchema.index({ createdAt: -1, _id: -1 }, { name: "admin_audit_createdAt_desc" });
adminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 }, { name: "admin_audit_target_createdAt" });

export type AdminAuditLogDocument = InferSchemaType<typeof adminAuditLogSchema>;

export const AdminAuditLog: Model<AdminAuditLogDocument> =
  (mongoose.models.AdminAuditLog as Model<AdminAuditLogDocument>) ||
  mongoose.model<AdminAuditLogDocument>("AdminAuditLog", adminAuditLogSchema);
