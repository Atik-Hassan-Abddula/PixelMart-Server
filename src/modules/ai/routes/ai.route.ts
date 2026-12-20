import { Router } from "express";
import { aiChatController, deleteAiConversationController, getAiConversationController, listAiConversationsController, recommendProductsController, renameAiConversationController } from "../controllers/ai.controller.js";
import { betterAuthSessionMiddleware } from "../../../middlewares/better-auth-session.js";

const router = Router();

const requireAuthenticated = (req: any, res: any, next: any) => {
  if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
  next();
};

// Existing public recommendation endpoint (kept)
router.post("/recommendations", recommendProductsController);

// Authenticated general AI assistant + conversation history
router.use("/chat", betterAuthSessionMiddleware, requireAuthenticated);
router.post("/chat", aiChatController);
router.get("/chat/conversations", listAiConversationsController);
router.get("/chat/conversations/:conversationId", getAiConversationController);
router.patch("/chat/conversations/:conversationId", renameAiConversationController);
router.delete("/chat/conversations/:conversationId", deleteAiConversationController);

export default router;
