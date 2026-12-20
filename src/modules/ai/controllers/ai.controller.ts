import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { chatRequestSchema, recommendationRequestSchema, renameConversationSchema } from "../validations/ai.validation.js";
import { chatWithAssistant, deleteAiConversation, getAiConversation, listAiConversations, recommendProducts, renameAiConversation } from "../services/ai-recommendation.service.js";

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function allowRate(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const cur = rateBuckets.get(key);
  if (!cur || cur.resetAt <= now) { rateBuckets.set(key, { count: 1, resetAt: now + windowMs }); return true; }
  if (cur.count >= limit) return false;
  cur.count += 1; return true;
}

export const recommendProductsController: RequestHandler = async (req, res, next) => {
  try {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (!allowRate(`rec:${ip}`, 20, 60_000)) {
      return res.status(429).json({ success: false, message: "Too many AI requests. Please try again shortly." });
    }
    const parsed = recommendationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid recommendation request.", errors: parsed.error.issues.map((issue) => ({ field: issue.path.join(".") || "body", message: issue.message })) });
    }
    const data = await recommendProducts({ query: parsed.data.query, ...(parsed.data.limit !== undefined ? { limit: parsed.data.limit } : {}) });
    return sendResponse(res, 200, { success: true, message: "Recommendations generated successfully.", data });
  } catch (error) { next(error); }
};

function requireUser(req: any, res: any) {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return null;
  }
  return req.user as { id: string; role: string | null };
}

export const aiChatController: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req, res); if (!user) return;
    if (!allowRate(`chat:${user.id}`, 20, 60_000)) {
      return res.status(429).json({ success: false, message: "Too many AI messages. Please wait a moment and try again." });
    }
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid chat request.", errors: parsed.error.issues.map((issue) => ({ field: issue.path.join(".") || "body", message: issue.message })) });
    }
    const data = await chatWithAssistant({ userId: user.id, role: user.role ?? null, message: parsed.data.message, ...(parsed.data.conversationId ? { conversationId: parsed.data.conversationId } : {}) });
    return sendResponse(res, 200, { success: true, message: "AI response generated.", data });
  } catch (error) { next(error); }
};

export const listAiConversationsController: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req, res); if (!user) return;
    const data = await listAiConversations(user.id);
    return sendResponse(res, 200, { success: true, message: "Conversations retrieved.", data });
  } catch (error) { next(error); }
};

export const getAiConversationController: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req, res); if (!user) return;
    const data = await getAiConversation(user.id, String(req.params.conversationId ?? ""));
    return sendResponse(res, 200, { success: true, message: "Conversation retrieved.", data });
  } catch (error) { next(error); }
};

export const renameAiConversationController: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req, res); if (!user) return;
    const parsed = renameConversationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid request.", errors: parsed.error.issues.map((issue) => ({ field: issue.path.join(".") || "body", message: issue.message })) });
    }
    const data = await renameAiConversation(user.id, String(req.params.conversationId ?? ""), parsed.data.title);
    return sendResponse(res, 200, { success: true, message: "Conversation renamed.", data });
  } catch (error) { next(error); }
};

export const deleteAiConversationController: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req, res); if (!user) return;
    const data = await deleteAiConversation(user.id, String(req.params.conversationId ?? ""));
    return sendResponse(res, 200, { success: true, message: "Conversation deleted.", data });
  } catch (error) { next(error); }
};
