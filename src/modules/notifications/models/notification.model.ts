import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  NOTIFICATION_ENTITY_TYPES,
  NOTIFICATION_RECIPIENT_ROLES,
  NOTIFICATION_TYPES,
} from "../types/notification.types.js";

const notificationSchema = new Schema(
  {
    recipientUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    recipientRole: {
      type: String,
      enum: [...NOTIFICATION_RECIPIENT_ROLES],
      required: false,
      default: null,
    },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", required: false, default: null },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: false, default: null },
    type: { type: String, enum: [...NOTIFICATION_TYPES], required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    productNameSnapshot: { type: String, required: false, trim: true, maxlength: 200, default: null },
    entityType: {
      type: String,
      enum: [...NOTIFICATION_ENTITY_TYPES],
      required: false,
      default: "SYSTEM",
    },
    entityId: { type: Schema.Types.ObjectId, required: false, default: null },
    actionUrl: { type: String, required: false, trim: true, maxlength: 500, default: null },
    eventKey: { type: String, required: true, trim: true, maxlength: 120 },
    isRead: { type: Boolean, required: true, default: false },
    readAt: { type: Date, required: false, default: null },
  },
  { timestamps: true, versionKey: false }
);

notificationSchema.index({ recipientUserId: 1, createdAt: -1, _id: -1 }, { name: "notifications_recipient_createdAt" });
notificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 }, { name: "notifications_recipient_isRead_createdAt" });
// Non-product notifications store productId: null, so this unique index also deduplicates them.
notificationSchema.index({ recipientUserId: 1, productId: 1, eventKey: 1 }, { unique: true, name: "notifications_recipient_product_event_unique" });

export type NotificationSchemaDocument = InferSchemaType<typeof notificationSchema>;

export const Notification: Model<NotificationSchemaDocument> =
  (mongoose.models.Notification as Model<NotificationSchemaDocument>) ||
  mongoose.model<NotificationSchemaDocument>("Notification", notificationSchema);
