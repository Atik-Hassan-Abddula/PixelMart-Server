import mongoose from "mongoose";
import { Order } from "../../orders/models/order.model.js";
import { calculateSellerMoney, PLATFORM_COMMISSION_RATE, SELLER_EARNING_RATE } from "./dashboard.service.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import type { SellerAnalyticsQuery } from "../../orders/validations/seller-order.validation.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}
function oid(id: string) { return new mongoose.Types.ObjectId(id); }
function monthExpr(dateField: string) {
  return { year: { $year: `$${dateField}` }, month: { $month: `$${dateField}` } };
}
function labelMonth(r: any) {
  return `${r._id.year}-${String(r._id.month).padStart(2, "0")}`;
}

function assertSellerId(sellerId: string): string {
  if (!sellerId || !mongoose.isValidObjectId(sellerId)) {
    throw createHttpError("Authentication required.", 401);
  }
  return sellerId;
}

export async function getSellerEarnings(sellerIdRaw: string) {
  const sellerId = assertSellerId(sellerIdRaw);

  // Realized earnings are based on PAID orders only (same source as dashboard).
  // Refunded orders are reported separately (PAID -> REFUNDED transition) and are NOT included in net earnings.
  const [paid, refunded, pending] = await Promise.all([
    orderRepository.aggregateSellerSales({ sellerId, paymentStatus: "PAID" }),
    orderRepository.aggregateSellerSales({ sellerId, paymentStatus: "REFUNDED" }),
    orderRepository.aggregateSellerSales({ sellerId, paymentStatus: "PENDING_PAYMENT" }),
  ]);

  const realized = calculateSellerMoney(paid.grossSales);
  const refundedMoney = calculateSellerMoney(refunded.grossSales);
  const pendingMoney = calculateSellerMoney(pending.grossSales);

  return {
    currency: "USD",
    commissionRate: PLATFORM_COMMISSION_RATE,
    sellerEarningRate: SELLER_EARNING_RATE,
    realized: {
      description: "Calculated from PAID orders containing this seller's items. No payout record exists in the system.",
      grossSales: realized.grossSales,
      platformCommission: realized.platformCommission,
      netEarnings: realized.netEarnings,
      orderCount: paid.orderCount,
      unitsSold: paid.unitsSold,
    },
    refunded: {
      description: "Orders refunded after payment (PAID -> REFUNDED). Excluded from realized net earnings.",
      grossSales: refundedMoney.grossSales,
      platformCommission: refundedMoney.platformCommission,
      netEarnings: refundedMoney.netEarnings,
      orderCount: refunded.orderCount,
      unitsSold: refunded.unitsSold,
    },
    pendingPayment: {
      description: "Orders awaiting payment. Not realized and not payable.",
      grossSales: pendingMoney.grossSales,
      platformCommission: pendingMoney.platformCommission,
      netEarnings: pendingMoney.netEarnings,
      orderCount: pending.orderCount,
      unitsSold: pending.unitsSold,
    },
    payoutStatus: {
      hasPayoutRecord: false,
      message: "No payout/settlement record exists. Net earnings are estimates based on paid order data.",
    },
  };
}

export async function getSellerAnalytics(sellerIdRaw: string, query: SellerAnalyticsQuery) {
  const sellerId = assertSellerId(sellerIdRaw);
  const sid = oid(sellerId);

  const now = new Date();
  const trendStart = new Date(now.getFullYear(), now.getMonth() - (query.months - 1), 1);
  const from = query.from;
  const to = query.to;

  const paidMatch: Record<string, unknown> = { paymentStatus: "PAID", "items.sellerId": sid };
  const paidDateRange: Record<string, Date> = {};
  if (from) paidDateRange.$gte = from;
  if (to) paidDateRange.$lte = to;
  // For trend we use paidAt and always constrain to selected range (or last N months).
  const trendMatch: Record<string, unknown> = { paymentStatus: "PAID", "items.sellerId": sid, paidAt: { $gte: from ?? trendStart, ...(to ? { $lte: to } : {}) } };
  const filteredPaidMatch: Record<string, unknown> = { ...paidMatch };
  if (from || to) filteredPaidMatch.paidAt = paidDateRange;

  const allSellerOrdersMatch: Record<string, unknown> = { "items.sellerId": sid };
  if (from || to) {
    const createdRange: Record<string, Date> = {};
    if (from) createdRange.$gte = from;
    if (to) createdRange.$lte = to;
    allSellerOrdersMatch.createdAt = createdRange;
  }

  const [trend, topProducts, statusCounts, totals] = await Promise.all([
    Order.aggregate([
      { $match: trendMatch },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sid } },
      { $group: { _id: monthExpr("paidAt"), unitsSold: { $sum: "$items.quantity" }, grossSales: { $sum: "$items.lineTotal" }, orders: { $addToSet: "$_id" } } },
      { $project: { _id: 1, unitsSold: 1, grossSales: 1, orderCount: { $size: "$orders" } } },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Order.aggregate([
      { $match: filteredPaidMatch },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sid } },
      { $group: { _id: "$items.productId", productName: { $first: "$items.productNameSnapshot" }, unitsSold: { $sum: "$items.quantity" }, grossSales: { $sum: "$items.lineTotal" } } },
      { $sort: { grossSales: -1, unitsSold: -1 } },
      { $limit: 10 },
      { $project: { _id: 0, productId: "$_id", productName: 1, unitsSold: 1, grossSales: 1 } },
    ]),
    Order.aggregate([
      { $match: allSellerOrdersMatch },
      { $group: { _id: "$paymentStatus", count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: filteredPaidMatch },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sid } },
      { $group: { _id: "$_id", gross: { $sum: "$items.lineTotal" }, units: { $sum: "$items.quantity" } } },
      { $group: { _id: null, grossSales: { $sum: "$gross" }, unitsSold: { $sum: "$units" }, paidOrderCount: { $sum: 1 } } },
    ]),
  ]);

  const money = calculateSellerMoney(totals[0]?.grossSales ?? 0);
  const statusMap = new Map(statusCounts.map((r: any) => [r._id, r.count]));

  return {
    currency: "USD",
    filters: {
      from: from ? from.toISOString() : null,
      to: to ? to.toISOString() : null,
      months: query.months,
    },
    totals: {
      grossSales: money.grossSales,
      platformCommission: money.platformCommission,
      netEarnings: money.netEarnings,
      unitsSold: totals[0]?.unitsSold ?? 0,
      paidOrderCount: totals[0]?.paidOrderCount ?? 0,
    },
    orderStatusBreakdown: {
      PENDING_PAYMENT: statusMap.get("PENDING_PAYMENT") ?? 0,
      PAID: statusMap.get("PAID") ?? 0,
      FAILED: statusMap.get("FAILED") ?? 0,
      CANCELLED: statusMap.get("CANCELLED") ?? 0,
      REFUNDED: statusMap.get("REFUNDED") ?? 0,
    },
    salesTrend: trend.map((r: any) => {
      const m = calculateSellerMoney(r.grossSales);
      return {
        label: labelMonth(r),
        unitsSold: r.unitsSold,
        grossSales: m.grossSales,
        platformCommission: m.platformCommission,
        netEarnings: m.netEarnings,
        orderCount: r.orderCount,
      };
    }),
    topProducts: topProducts.map((p: any) => {
      const m = calculateSellerMoney(p.grossSales);
      return {
        productId: String(p.productId),
        productName: p.productName,
        unitsSold: p.unitsSold,
        grossSales: m.grossSales,
        platformCommission: m.platformCommission,
        netEarnings: m.netEarnings,
      };
    }),
  };
}
