import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const aiMessageSchema = new Schema(
  {
    role: { type: String, enum: ["user", "assistant", "system"], required: true },
    content: { type: String, required: true, trim: true, maxlength: 12000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const aiConversationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120, default: "New Chat" },
    messages: { type: [aiMessageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, versionKey: false }
);

aiConversationSchema.index({ userId: 1, updatedAt: -1 });

export type AiConversationDocument = InferSchemaType<typeof aiConversationSchema>;
export type AiConversationModel = Model<AiConversationDocument>;

export const AiConversation: AiConversationModel =
  (mongoose.models.AiConversation as AiConversationModel) ||
  mongoose.model<AiConversationDocument>("AiConversation", aiConversationSchema);
