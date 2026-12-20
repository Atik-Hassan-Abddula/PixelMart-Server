import mongoose from "mongoose";
import { orderRepository } from "../repositories/order.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { paymentRepository } from "../../payments/repositories/payment.repository.js";
import { calculateSellerMoney } from "../../dashboard/services/dashboard.service.js";
import type { SellerOrderListQuery } from "../validations/seller-order.validation.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function assertSellerId(sellerId: string): string {
  if (!sellerId || !mongoose.isValidObjectId(sellerId)) {
    throw createHttpError("Authentication required.", 401);
  }
  return sellerId;
}

type OrderItemLike = {
  productId?: unknown;
  productNameSnapshot?: unknown;
  categoryId?: unknown;
  thumbnailFileId?: unknown;
  unitPrice?: unknown;
  discountPrice?: unknown;
  effectivePrice?: unknown;
  quantity?: unknown;
  lineTotal?: unknown;
  sellerId?: unknown;
};

type OrderLike = {
  _id?: unknown;
  buyerId?: unknown;
  items?: OrderItemLike[];
  currency?: unknown;
  paymentStatus?: unknown;
  paidAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  total?: unknown;
  subtotal?: unknown;
};

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

function toMoney(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function computeSellerFinancials(items: Array<{ lineTotal: number }>, paymentStatus: string) {
  const grossSales = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  // Realized earnings are based on PAID orders only. Refunded/other statuses are not realized seller revenue.
  if (paymentStatus === "PAID") {
    return { ...calculateSellerMoney(grossSales), isRealized: true };
  }
  const zero = calculateSellerMoney(0);
  return {
    grossSales,
    platformCommission: zero.platformCommission,
    netEarnings: zero.netEarnings,
    isRealized: false,
  };
}

export function mapSellerItems(order: OrderLike, sellerId: string) {
  return (order.items ?? [])
    .filter((item) => String(item.sellerId ?? "") === sellerId)
    .map((item) => {
      const lineTotal = roundMoney(toMoney(item.lineTotal));
      const paymentStatus = String(order.paymentStatus ?? "");
      const money = paymentStatus === "PAID" ? calculateSellerMoney(lineTotal) : calculateSellerMoney(0);
      return {
        productId: String(item.productId ?? ""),
        productNameSnapshot: String(item.productNameSnapshot ?? ""),
        categoryId: item.categoryId ? String(item.categoryId) : null,
        thumbnailFileId: item.thumbnailFileId ? String(item.thumbnailFileId) : null,
        unitPrice: toMoney(item.unitPrice),
        discountPrice: item.discountPrice == null ? null : toMoney(item.discountPrice),
        effectivePrice: toMoney(item.effectivePrice),
        quantity: toMoney(item.quantity),
        lineTotal,
        sellerGross: lineTotal,
        platformCommission: paymentStatus === "PAID" ? money.platformCommission : 0,
        sellerNetEarnings: paymentStatus === "PAID" ? money.netEarnings : 0,
        earningsRealized: paymentStatus === "PAID",
      };
    });
}

function toBuyerDto(user: { _id?: unknown; name?: unknown; email?: unknown } | undefined, buyerId: string) {
  if (!user) {
    return { id: buyerId, name: "Unknown buyer", email: null as string | null };
  }
  return {
    id: String(user._id ?? buyerId),
    name: String(user.name ?? "Unknown buyer"),
    email: typeof user.email === "string" ? user.email : null,
  };
}

async function resolveBuyerSearchIds(search: string): Promise<{ orderId?: string; buyerIds?: string[] }> {
  const trimmed = search.trim();
  if (!trimmed) return {};

  if (mongoose.isValidObjectId(trimmed)) {
    return { orderId: trimmed };
  }

  // Prefer exact email match when it looks like an email; also include name/email partial matches.
  const exactEmailIds = trimmed.includes("@") ? await userRepository.findIdsByExactEmail(trimmed) : [];
  const fuzzy = await userRepository.searchSafeUsers(trimmed, 20);
  const ids = Array.from(new Set([...exactEmailIds, ...fuzzy.map((u) => String((u as { _id: unknown })._id))]));
  return { buyerIds: ids };
}

export async function listSellerOrders(sellerIdRaw: string, query: SellerOrderListQuery) {
  const sellerId = assertSellerId(sellerIdRaw);

  let orderId: string | undefined;
  let buyerIds: string[] | undefined;
  if (query.search) {
    const resolved = await resolveBuyerSearchIds(query.search);
    orderId = resolved.orderId;
    buyerIds = resolved.orderId ? undefined : (resolved.buyerIds ?? []);
  }

  const result = await orderRepository.findSellerOrdersPaginated({
    sellerId,
    page: query.page,
    limit: query.limit,
    ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    ...(orderId ? { orderId } : {}),
    ...(buyerIds ? { buyerIds } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
  });

  const buyerIdSet = Array.from(new Set(result.orders.map((o) => String((o as OrderLike).buyerId ?? "")).filter(Boolean)));
  const buyers = await userRepository.findUsersByIds(buyerIdSet);
  const buyerMap = new Map(buyers.map((u) => [String((u as { _id: unknown })._id), u as { _id?: unknown; name?: unknown; email?: unknown }]));

  return {
    orders: result.orders.map((order) => {
      const o = order as OrderLike;
      const sellerItems = mapSellerItems(o, sellerId);
      const paymentStatus = String(o.paymentStatus ?? "");
      const financials = computeSellerFinancials(sellerItems, paymentStatus);
      const buyerId = String(o.buyerId ?? "");
      return {
        id: String(o._id ?? ""),
        buyerId,
        buyer: toBuyerDto(buyerMap.get(buyerId), buyerId),
        currency: String(o.currency ?? "USD"),
        paymentStatus,
        paidAt: o.paidAt ?? null,
        createdAt: o.createdAt ?? null,
        updatedAt: o.updatedAt ?? null,
        sellerGrossTotal: roundMoney(sellerItems.reduce((sum, item) => sum + item.lineTotal, 0)),
        platformCommission: financials.platformCommission,
        sellerNetEarnings: financials.netEarnings,
        earningsRealized: financials.isRealized,
        sellerUnits: sellerItems.reduce((sum, item) => sum + item.quantity, 0),
        itemCount: sellerItems.length,
        items: sellerItems.map(({ categoryId, thumbnailFileId, sellerGross, ...item }) => ({
          ...item,
          thumbnailFileId,
        })),
      };
    }),
    total: result.total,
    currentPage: query.page,
    totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
    pageSize: query.limit,
  };
}

export async function getSellerOrderDetail(sellerIdRaw: string, orderIdRaw: string) {
  const sellerId = assertSellerId(sellerIdRaw);
  const orderId = String(orderIdRaw ?? "").trim();
  if (!mongoose.isValidObjectId(orderId)) {
    throw createHttpError("Order not found.", 404);
  }

  const order = await orderRepository.findSellerOrderById({ sellerId, orderId });
  if (!order) {
    throw createHttpError("Order not found.", 404);
  }

  const o = order as OrderLike;
  const buyerId = String(o.buyerId ?? "");
  const [buyers, payment] = await Promise.all([
    buyerId ? userRepository.findUsersByIds([buyerId]) : Promise.resolve([]),
    paymentRepository.findLatestByOrderId(orderId),
  ]);
  const buyer = toBuyerDto(buyers[0] as { _id?: unknown; name?: unknown; email?: unknown } | undefined, buyerId);
  const sellerItems = mapSellerItems(o, sellerId);
  const paymentStatus = String(o.paymentStatus ?? "");
  const financials = computeSellerFinancials(sellerItems, paymentStatus);

  const paymentDto = payment
    ? {
        id: String((payment as { _id?: unknown })._id ?? ""),
        status: String((payment as { status?: unknown }).status ?? ""),
        provider: String((payment as { provider?: unknown }).provider ?? ""),
        amount: toMoney((payment as { amount?: unknown }).amount),
        currency: String((payment as { currency?: unknown }).currency ?? o.currency ?? "USD"),
        paidAt: (payment as { paidAt?: unknown }).paidAt ?? null,
        refundedAt: (payment as { refundedAt?: unknown }).refundedAt ?? null,
        createdAt: (payment as { createdAt?: unknown }).createdAt ?? null,
        updatedAt: (payment as { updatedAt?: unknown }).updatedAt ?? null,
        // Explicitly omit Stripe IDs/secrets and metadata.
      }
    : null;

  return {
    id: String(o._id ?? ""),
    orderId: String(o._id ?? ""),
    paymentStatus,
    paidAt: o.paidAt ?? null,
    createdAt: o.createdAt ?? null,
    updatedAt: o.updatedAt ?? null,
    currency: String(o.currency ?? "USD"),
    buyer,
    items: sellerItems,
    sellerTotals: {
      grossSales: roundMoney(sellerItems.reduce((sum, item) => sum + item.lineTotal, 0)),
      platformCommission: financials.platformCommission,
      netEarnings: financials.netEarnings,
      earningsRealized: financials.isRealized,
      units: sellerItems.reduce((sum, item) => sum + item.quantity, 0),
      itemCount: sellerItems.length,
    },
    payment: paymentDto,
    refund: {
      isRefunded: paymentStatus === "REFUNDED" || String((payment as { status?: unknown } | null)?.status ?? "") === "REFUNDED",
      refundedAt: (payment as { refundedAt?: unknown } | null)?.refundedAt ?? null,
      note: paymentStatus === "REFUNDED"
        ? "Refunded order. Seller earnings are not realized for refunded purchases."
        : "No refund recorded for this order.",
    },
  };
}

export async function getSellerCustomerSummary(sellerIdRaw: string) {
  const sellerId = assertSellerId(sellerIdRaw);
  const sellerObjectId = new mongoose.Types.ObjectId(sellerId);

  // Use raw collection aggregate via model through orderRepository? Repository has no summary method.
  // Keep it simple and safe by using Order model indirectly would break layering; instead use repository aggregate-like method.
  // We'll compute using existing repo methods where possible.
  const [paid, refunded] = await Promise.all([
    orderRepository.aggregateSellerSales({ sellerId, paymentStatus: "PAID" }),
    orderRepository.aggregateSellerSales({ sellerId, paymentStatus: "REFUNDED" }),
  ]);

  // Unique customers (buyers who have any order containing this seller's items).
  // Use a narrow aggregate on Order model via mongoose model import? Better add repo method; but to avoid more edits,
  // compute from paginated scan is unsafe. We'll do a small inline aggregate using Order through a dynamic import? No.
  // Instead, add a repository method below by editing repository file would be best. For now use Order model here is layering drift.
  // To preserve layering, we'll add repository method; but we already wrote file. We'll adjust after.
  const uniqueCustomers = await orderRepository.countSellerUniqueCustomers(sellerId);

  const paidMoney = calculateSellerMoney(paid.grossSales);

  return {
    totalUniqueCustomers: uniqueCustomers,
    totalPaidPurchases: paid.orderCount,
    totalRefundedPurchases: refunded.orderCount,
    totalSellerEarningsFromPaidSales: paidMoney.netEarnings,
    currency: "USD",
    totals: {
      paidGrossSales: paidMoney.grossSales,
      paidPlatformCommission: paidMoney.platformCommission,
      paidNetEarnings: paidMoney.netEarnings,
      paidUnitsSold: paid.unitsSold,
      refundedGrossSales: roundMoney(refunded.grossSales),
      refundedUnitsSold: refunded.unitsSold,
    },
  };
}
