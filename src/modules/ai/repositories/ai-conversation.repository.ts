import mongoose from "mongoose";
import { AiConversation } from "../models/ai-conversation.model.js";

function oid(id: string) {
  return mongoose.isValidObjectId(id) ? new mongoose.Types.ObjectId(id) : null;
}

export const aiConversationRepository = {
  async create(userId: string, title?: string) {
    return AiConversation.create({ userId, title: title?.trim() || "New Chat", messages: [], lastMessageAt: new Date() });
  },

  async listByUser(userId: string, limit = 20) {
    const userObjectId = oid(userId);
    if (!userObjectId) return [];
    return AiConversation.find({ userId: userObjectId })
      .select("_id title lastMessageAt createdAt updatedAt")
      .sort({ updatedAt: -1, _id: -1 })
      .limit(limit)
      .lean();
  },

  async findOwnedById(userId: string, conversationId: string) {
    const userObjectId = oid(userId);
    if (!userObjectId || !mongoose.isValidObjectId(conversationId)) return null;
    return AiConversation.findOne({ _id: conversationId, userId: userObjectId });
  },

  async appendMessages(userId: string, conversationId: string, messages: Array<{ role: "user" | "assistant"; content: string; createdAt?: Date }>, title?: string) {
    const userObjectId = oid(userId);
    if (!userObjectId || !mongoose.isValidObjectId(conversationId)) return null;
    const now = new Date();
    const update: Record<string, unknown> = {
      $push: { messages: { $each: messages.map((m) => ({ ...m, createdAt: m.createdAt ?? now })), $slice: -40 } },
      $set: { lastMessageAt: now, ...(title ? { title } : {}) },
    };
    return AiConversation.findOneAndUpdate({ _id: conversationId, userId: userObjectId }, update, { new: true });
  },

  async rename(userId: string, conversationId: string, title: string) {
    const userObjectId = oid(userId);
    if (!userObjectId || !mongoose.isValidObjectId(conversationId)) return null;
    return AiConversation.findOneAndUpdate(
      { _id: conversationId, userId: userObjectId },
      { $set: { title: title.trim().slice(0, 120) || "New Chat" } },
      { new: true }
    ).select("_id title lastMessageAt createdAt updatedAt");
  },

  async deleteOwned(userId: string, conversationId: string) {
    const userObjectId = oid(userId);
    if (!userObjectId || !mongoose.isValidObjectId(conversationId)) return null;
    return AiConversation.findOneAndDelete({ _id: conversationId, userId: userObjectId }).select("_id");
  },
};

