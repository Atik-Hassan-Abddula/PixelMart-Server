import { env } from "../../../config/env.js";
import { listPublicProducts } from "../../products/services/public-product.service.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

type SafeProduct = {
  id: string;
  name: string;
  shortDescription: string;
  categoryName: string | null;
  price: number;
  tags: string[];
};

function extractJsonArray(text: string): unknown[] {
  const trimmed = text.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as any).recommendations)) {
      return (parsed as any).recommendations;
    }
  } catch {
    // fall through
  }
  const match = trimmed.match(/\[[\s\S]*\]/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function callGroq(prompt: string): Promise<string> {
  if (!env.GROQ_API_KEY) {
    throw createHttpError("AI recommendations are not configured.", 503);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.GROQ_MODEL || "llama-3.1-8b-instant",
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          {
            role: "system",
            content:
              "You are a marketplace product recommendation assistant. You must only recommend products from the provided catalog. Never invent products, prices, sellers, or availability. Return ONLY JSON: {\"recommendations\":[{\"productId\":\"...\",\"reason\":\"...\"}]}. Include up to the requested limit. If none match, return {\"recommendations\":[]}.",
          },
          { role: "user", content: prompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw createHttpError("AI recommendation provider is unavailable.", 502);
    }
    const json = await res.json() as any;
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw createHttpError("AI recommendation provider returned an invalid response.", 502);
    }
    return content;
  } catch (error: any) {
    if (error?.name === "AbortError") {
      throw createHttpError("AI recommendation request timed out.", 504);
    }
    if (error?.statusCode) throw error;
    throw createHttpError("AI recommendation provider is unavailable.", 502);
  } finally {
    clearTimeout(timeout);
  }
}

export async function recommendProducts(input: { query: string; limit?: number }) {
  const limit = Math.min(6, Math.max(1, input.limit ?? 4));
  // Use real approved marketplace products only.
  const catalog = await listPublicProducts({ page: 1, limit: 24, sort: "newest" });

  const products: SafeProduct[] = catalog.products.map((p) => ({
    id: p.id,
    name: p.name,
    shortDescription: p.shortDescription.slice(0, 160),
    categoryName: p.category?.name ?? null,
    price: p.effectivePrice,
    tags: (p.tags ?? []).slice(0, 6),
  }));

  if (products.length === 0) {
    return { query: input.query, recommendations: [], note: "No approved products are available for recommendations." };
  }

  const prompt = [
    `User request: ${input.query}`,
    `Max recommendations: ${limit}`,
    "Catalog (approved products only):",
    JSON.stringify(products),
  ].join("\n");

  const raw = await callGroq(prompt);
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
    if (!product) continue; // validate against approved catalog
    seen.add(productId);
    recommendations.push({
      productId,
      reason: reasonRaw.trim().slice(0, 180) || "Matches your request.",
      product: {
        id: product.id,
        name: product.name,
        shortDescription: product.shortDescription,
        price: product.price,
        categoryName: product.categoryName,
      },
    });
    if (recommendations.length >= limit) break;
  }

  return {
    query: input.query,
    recommendations,
    note: recommendations.length === 0 ? "No matching approved products were found for that request." : null,
  };
}
