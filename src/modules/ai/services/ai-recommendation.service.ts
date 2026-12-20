import { env } from "../../../config/env.js";
import { listPublicProducts } from "../../products/services/public-product.service.js";
import { listActiveCategories } from "../../categories/services/category.service.js";
import { aiConversationRepository } from "../repositories/ai-conversation.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

type SafeProduct = { id: string; name: string; shortDescription: string; categoryName: string | null; price: number; tags: string[] };
type ChatRole = "user" | "assistant";

function extractJsonArray(text: string): unknown[] {
  const trimmed = text.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as any).recommendations)) return (parsed as any).recommendations;
  } catch {}
  const match = trimmed.match(/\[[\s\S]*\]/);
  if (!match) return [];
  try { const parsed = JSON.parse(match[0]); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

function sanitizeProviderDetail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  // Never include secrets/tokens; keep only a short safe diagnostic.
  return cleaned.slice(0, 160);
}

async function callGroq(messages: Array<{ role: "system" | "user" | "assistant"; content: string }>, opts?: { temperature?: number; maxTokens?: number; timeoutMs?: number }): Promise<string> {
  if (!env.GROQ_API_KEY) {
    throw createHttpError("AI assistant is not configured on the server.", 503);
  }
  const model = env.GROQ_MODEL || "qwen/qwen3.8-27b";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts?.timeoutMs ?? 20000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
        temperature: opts?.temperature ?? 0.4,
        max_tokens: opts?.maxTokens ?? 1200,
        messages,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      let providerMessage: string | null = null;
      let providerCode: string | null = null;
      try {
        const errJson = await res.json() as any;
        providerMessage = sanitizeProviderDetail(errJson?.error?.message);
        providerCode = sanitizeProviderDetail(errJson?.error?.code);
      } catch {
        // ignore parse errors
      }

      if (res.status === 401 || res.status === 403) {
        throw createHttpError("AI provider authentication failed. Check server GROQ_API_KEY configuration.", 502);
      }
      if (res.status === 404 && providerCode === "model_not_found") {
        throw createHttpError(`AI model is unavailable (${model}). Update GROQ_MODEL to a supported Groq model.`, 502);
      }
      if (res.status === 429) {
        throw createHttpError("AI provider rate limit reached. Please try again shortly.", 429);
      }
      if (res.status >= 500) {
        throw createHttpError("AI provider is temporarily unavailable. Please try again.", 502);
      }
      throw createHttpError(providerMessage ? `AI request failed: ${providerMessage}` : "AI provider request failed.", 502);
    }

    const json = await res.json() as any;
    const content = json?.choices?.[0]?.message?.content;
    const reasoning = json?.choices?.[0]?.message?.reasoning;
    const text = typeof content === "string" && content.trim() ? content : (typeof reasoning === "string" ? reasoning : "");
    if (typeof text !== "string" || !text.trim()) {
      throw createHttpError("AI provider returned an invalid response.", 502);
    }
    return text.trim();
  } catch (error: any) {
    if (error?.name === "AbortError") throw createHttpError("AI request timed out. Please try again.", 504);
    if (error?.statusCode) throw error;
    // Network/DNS/fetch failure
    throw createHttpError("AI provider is unavailable. Check server internet connection and Groq configuration.", 502);
  } finally {
    clearTimeout(timeout);
  }
}

async function buildMarketplaceContext(message: string, user?: { id: string; role: string | null }) {
  const q = message.toLowerCase();
  const wantsProducts = /(product|template|asset|buy|purchase|price|catalog|category|recommend|find|sell|digital|download)/i.test(message);
  const wantsOrders = /(order|payment|paid|refund|download|purchase history|my order|buyer)/i.test(message);
  const wantsSeller = /(seller|earnings|commission|customer order|my sales|dashboard)/i.test(message);

  const parts: string[] = [];
  if (wantsProducts) {
    try {
      const [catalog, categories] = await Promise.all([
        listPublicProducts({ page: 1, limit: 8, sort: "newest", ...(message.trim().length >= 3 ? { search: message.trim().slice(0, 80) } : {}) }).catch(() => null),
        listActiveCategories().catch(() => []),
      ]);
      if (catalog?.products?.length) {
        const items = catalog.products.map((p) => ({ id: p.id, name: p.name, price: p.effectivePrice, category: p.category?.name ?? null, rating: p.averageRating, reviews: p.reviewCount, sales: p.salesCount, shortDescription: p.shortDescription.slice(0, 120) }));
        parts.push(`Verified PixelMart approved products (real DB): ${JSON.stringify(items)}`);
      } else {
        const fallback = await listPublicProducts({ page: 1, limit: 6, sort: "newest" }).catch(() => null);
        if (fallback?.products?.length) {
          parts.push(`Verified PixelMart approved products (real DB): ${JSON.stringify(fallback.products.map((p) => ({ id: p.id, name: p.name, price: p.effectivePrice, category: p.category?.name ?? null })))}`);
        } else {
          parts.push("Verified PixelMart product lookup: no matching approved products found.");
        }
      }
      if (Array.isArray(categories) && categories.length) {
        parts.push(`Verified PixelMart active categories: ${JSON.stringify(categories.slice(0, 12).map((c: any) => ({ id: c.id, name: c.name, slug: c.slug })))}`);
      }
    } catch {}
  }

  if (user?.id && user.role === "BUYER" && wantsOrders) {
    try {
      const result = await orderRepository.findByBuyerIdPaginated({ buyerId: user.id, page: 1, limit: 5 });
      const orders = (result.orders as any[]).map((o) => ({ id: String(o._id), paymentStatus: o.paymentStatus, total: o.total, currency: o.currency, createdAt: o.createdAt, paidAt: o.paidAt ?? null, itemCount: Array.isArray(o.items) ? o.items.length : 0 }));
      parts.push(`Authenticated buyer's own recent orders (real DB, owner-only): ${JSON.stringify({ total: result.total, orders })}`);
    } catch {}
  }

  if (user?.id && user.role === "SELLER" && (wantsOrders || wantsSeller)) {
    try {
      const result = await orderRepository.findSellerOrdersPaginated({ sellerId: user.id, page: 1, limit: 5 });
      const orders = (result.orders as any[]).map((o) => {
        const sellerItems = (o.items ?? []).filter((it: any) => String(it.sellerId ?? "") === user.id);
        return { id: String(o._id), paymentStatus: o.paymentStatus, createdAt: o.createdAt, paidAt: o.paidAt ?? null, sellerGross: sellerItems.reduce((s: number, it: any) => s + Number(it.lineTotal ?? 0), 0), units: sellerItems.reduce((s: number, it: any) => s + Number(it.quantity ?? 0), 0) };
      });
      parts.push(`Authenticated seller's own recent seller-order records (real DB, seller-owned items only): ${JSON.stringify({ total: result.total, orders })}`);
    } catch {}
  }

  if (user?.id && user.role === "ADMIN" && /(admin|dashboard|platform|users|orders|payments)/i.test(message)) {
    parts.push("Admin context: user is authenticated as ADMIN. Provide admin guidance only for authorized admin features; do not claim actions were performed.");
  }

  // Generic platform facts (safe/static)
  if (/(pixelmart|commission|seller share|platform fee|refund|download|checkout|stripe|review)/i.test(message)) {
    parts.push("PixelMart facts (from codebase): platform commission 10% and seller share 90% on realized paid sales; digital downloads are available for paid orders; reviews require eligible verified purchases; checkout uses Stripe on backend; refunds/chargebacks are handled by existing payment/order rules and refunded orders are not realized seller revenue.");
  }

  return parts.join("\n\n");
}

function makeTitle(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  return cleaned.length <= 60 ? cleaned : `${cleaned.slice(0, 57)}...`;
}

export async function recommendProducts(input: { query: string; limit?: number }) {
  const limit = Math.min(6, Math.max(1, input.limit ?? 4));
  const catalog = await listPublicProducts({ page: 1, limit: 24, sort: "newest" });
  const products: SafeProduct[] = catalog.products.map((p) => ({
    id: p.id,
    name: p.name,
    shortDescription: p.shortDescription.slice(0, 160),
    categoryName: p.category?.name ?? null,
    price: p.effectivePrice,
    tags: (p.tags ?? []).slice(0, 6),
  }));
  if (products.length === 0) return { query: input.query, recommendations: [], note: "No approved products are available for recommendations." };

  const prompt = [`User request: ${input.query}`, `Max recommendations: ${limit}`, "Catalog (approved products only):", JSON.stringify(products)].join("\n");
  const raw = await callGroq([
    { role: "system", content: "You are a marketplace product recommendation assistant. You must only recommend products from the provided catalog. Never invent products, prices, sellers, or availability. Return ONLY JSON: {\"recommendations\":[{\"productId\":\"...\",\"reason\":\"...\"}]}. Include up to the requested limit. If none match, return {\"recommendations\":[]}." },
    { role: "user", content: prompt },
  ], { temperature: 0.2, maxTokens: 400, timeoutMs: 12000 });
  const items = extractJsonArray(raw);
  const byId = new Map(products.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const recommendations: Array<{ productId: string; reason: string; product: { id: string; name: string; shortDescription: string; price: number; categoryName: string | null } }> = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const productId = typeof (item as any).productId === "string" ? (item as any).productId : null;
    const reasonRaw = typeof (item as any).reason === "string" ? (item as any).reason : "Matches your request.";
    if (!productId || seen.has(productId)) continue;
    const product = byId.get(productId);
    if (!product) continue;
    seen.add(productId);
    recommendations.push({ productId, reason: reasonRaw.trim().slice(0, 180) || "Matches your request.", product: { id: product.id, name: product.name, shortDescription: product.shortDescription, price: product.price, categoryName: product.categoryName } });
    if (recommendations.length >= limit) break;
  }
  return { query: input.query, recommendations, note: recommendations.length === 0 ? "No matching approved products were found for that request." : null };
}

export async function listAiConversations(userId: string) {
  const rows = await aiConversationRepository.listByUser(userId, 30);
  return rows.map((r: any) => ({ id: String(r._id), title: r.title, lastMessageAt: r.lastMessageAt ?? r.updatedAt ?? null, createdAt: r.createdAt ?? null, updatedAt: r.updatedAt ?? null }));
}

export async function getAiConversation(userId: string, conversationId: string) {
  const convo = await aiConversationRepository.findOwnedById(userId, conversationId);
  if (!convo) throw createHttpError("Conversation not found.", 404);
  return {
    id: String((convo as any)._id),
    title: (convo as any).title,
    lastMessageAt: (convo as any).lastMessageAt ?? null,
    createdAt: (convo as any).createdAt ?? null,
    updatedAt: (convo as any).updatedAt ?? null,
    messages: ((convo as any).messages ?? []).map((m: any) => ({ role: m.role, content: m.content, createdAt: m.createdAt ?? null })).filter((m: any) => m.role === "user" || m.role === "assistant"),
  };
}

export async function deleteAiConversation(userId: string, conversationId: string) {
  const deleted = await aiConversationRepository.deleteOwned(userId, conversationId);
  if (!deleted) throw createHttpError("Conversation not found.", 404);
  return { id: String((deleted as any)._id), deleted: true };
}

export async function renameAiConversation(userId: string, conversationId: string, title: string) {
  const updated = await aiConversationRepository.rename(userId, conversationId, title);
  if (!updated) throw createHttpError("Conversation not found.", 404);
  return { id: String((updated as any)._id), title: (updated as any).title, lastMessageAt: (updated as any).lastMessageAt ?? null, createdAt: (updated as any).createdAt ?? null, updatedAt: (updated as any).updatedAt ?? null };
}

export async function chatWithAssistant(input: { userId: string; role: string | null; conversationId?: string; message: string; }) {
  const message = input.message.trim();
  if (!message) throw createHttpError("Message is required.", 400);

  let conversation = input.conversationId
    ? await aiConversationRepository.findOwnedById(input.userId, input.conversationId)
    : null;
  if (input.conversationId && !conversation) throw createHttpError("Conversation not found.", 404);
  if (!conversation) {
    conversation = await aiConversationRepository.create(input.userId, makeTitle(message));
  }

  const prior = ((conversation as any).messages ?? []).filter((m: any) => m.role === "user" || m.role === "assistant").slice(-12).map((m: any) => ({ role: m.role as ChatRole, content: String(m.content ?? "").slice(0, 4000) }));
  const marketplaceContext = await buildMarketplaceContext(message, { id: input.userId, role: input.role });

  const system = [
    "You are PixelMart AI Assistant, a general-purpose assistant for the PixelMart website.",
    "You can help with general knowledge, programming/coding (Java, Python, JavaScript, TypeScript, C, C++, PHP, HTML, CSS, React, Next.js, Node.js, Express, MongoDB, SQL, Git/GitHub, APIs, DSA), education, math, science, writing, grammar, translation, summarization, rewriting, and problem solving.",
    "You also help with PixelMart marketplace questions (products, buying, orders, downloads, seller/admin guidance) using only verified context provided to you.",
    "Language rules: reply in the user's language (Bangla, English, or Banglish) based on the user's message. You may translate when asked.",
    "Writing rules: when asked to rewrite/improve/correct/organize text, preserve meaning and important facts unless user asks to change them. Do not invent names, dates, numbers, or facts. Return clean copy-friendly output.",
    "Truth/safety rules: never invent PixelMart products, prices, order/payment statuses, users, or policies. If verified data is missing, say so clearly. Do not claim you executed code, browsed the web, accessed files, generated images, or performed payments/refunds/account/admin actions. Never expose secrets, passwords, tokens, or private data.",
    "Formatting: use clear Markdown. Use fenced code blocks for code. Be practical and step-by-step when helpful.",
    marketplaceContext ? `Verified PixelMart context (use only if relevant):\n${marketplaceContext}` : "Verified PixelMart context: none for this message.",
  ].join("\n\n");

  const answer = await callGroq([
    { role: "system", content: system },
    ...prior,
    { role: "user", content: message },
  ], { temperature: 0.4, maxTokens: 1400, timeoutMs: 25000 });

  const title = (!prior.length && ((conversation as any).title === "New Chat" || !(conversation as any).title)) ? makeTitle(message) : undefined;
  const updated = await aiConversationRepository.appendMessages(input.userId, String((conversation as any)._id), [
    { role: "user", content: message },
    { role: "assistant", content: answer },
  ], title);

  const convo = updated ?? conversation;
  return {
    conversation: {
      id: String((convo as any)._id),
      title: (convo as any).title || makeTitle(message),
      lastMessageAt: (convo as any).lastMessageAt ?? new Date().toISOString(),
    },
    message: { role: "assistant" as const, content: answer },
  };
}



