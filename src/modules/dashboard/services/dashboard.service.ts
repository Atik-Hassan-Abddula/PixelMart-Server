import mongoose from "mongoose";
import { User } from "../../users/models/user.model.js";
import { Product } from "../../products/models/product.model.js";
import { Order } from "../../orders/models/order.model.js";
import { Review } from "../../reviews/models/review.model.js";
import { Category } from "../../categories/models/category.model.js";

export const PLATFORM_COMMISSION_RATE = 0.10;
export const SELLER_EARNING_RATE = 0.90;

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}
function oid(id: string) { return new mongoose.Types.ObjectId(id); }
function monthExpr(dateField: string) {
  return { year: { $year: `$${dateField}` }, month: { $month: `$${dateField}` } };
}

export function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

export function calculateSellerMoney(grossSales: number) {
  const gross = Number.isFinite(grossSales) ? grossSales : 0;
  return {
    grossSales: roundMoney(gross),
    platformCommission: roundMoney(gross * PLATFORM_COMMISSION_RATE),
    netEarnings: roundMoney(gross * SELLER_EARNING_RATE),
  };
}

export async function getAdminDashboard() {
  const now = new Date();
  const last12 = new Date(now.getFullYear(), now.getMonth() - 11, 1);

  const [
    userCounts,
    productCounts,
    orderCounts,
    revenueAgg,
    monthlySales,
    monthlyRevenue,
    userRegs,
    categoryDist,
    topSelling,
    recentOrders,
    recentUsers,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    Product.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.aggregate([{ $group: { _id: "$paymentStatus", count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID" } },
      { $group: { _id: null, verifiedGrossRevenue: { $sum: "$total" }, paidOrders: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID", paidAt: { $gte: last12 } } },
      { $group: { _id: monthExpr("paidAt"), sales: { $sum: 1 } } },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID", paidAt: { $gte: last12 } } },
      { $group: { _id: monthExpr("paidAt"), revenue: { $sum: "$total" } } },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: last12 } } },
      { $group: { _id: monthExpr("createdAt"), count: { $sum: 1 } } },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Product.aggregate([
      { $group: { _id: "$categoryId", productCount: { $sum: 1 } } },
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "category" } },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, categoryId: "$_id", categoryName: { $ifNull: ["$category.name", "Unknown"] }, productCount: 1 } },
      { $sort: { productCount: -1, categoryName: 1 } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $group: { _id: "$items.productId", productName: { $first: "$items.productNameSnapshot" }, unitsSold: { $sum: "$items.quantity" }, grossSales: { $sum: "$items.lineTotal" } } },
      { $sort: { unitsSold: -1, grossSales: -1 } },
      { $limit: 5 },
      { $project: { _id: 0, productId: "$_id", productName: 1, unitsSold: 1, grossSales: 1 } },
    ]),
    Order.find().sort({ createdAt: -1, _id: -1 }).limit(5).select("_id buyerId total currency paymentStatus paidAt createdAt").lean(),
    User.find().sort({ createdAt: -1, _id: -1 }).limit(5).select("_id name email role status createdAt").lean(),
  ]);

  const roleMap = new Map(userCounts.map((r: any) => [r._id, r.count]));
  const productMap = new Map(productCounts.map((r: any) => [r._id, r.count]));
  const orderMap = new Map(orderCounts.map((r: any) => [r._id, r.count]));
  const verifiedGrossRevenue = revenueAgg[0]?.verifiedGrossRevenue ?? 0;

  const fmtMonth = (r: any) => ({ year: r._id.year, month: r._id.month, label: `${r._id.year}-${String(r._id.month).padStart(2, "0")}` });

  return {
    totals: {
      totalUsers: (roleMap.get("BUYER") ?? 0) + (roleMap.get("SELLER") ?? 0) + (roleMap.get("ADMIN") ?? 0),
      totalSellers: roleMap.get("SELLER") ?? 0,
      totalBuyers: roleMap.get("BUYER") ?? 0,
      totalAdmins: roleMap.get("ADMIN") ?? 0,
      totalProducts: [...productMap.values()].reduce((a: number, b: number) => a + b, 0),
      pendingProductApprovals: productMap.get("PENDING") ?? 0,
      approvedProducts: productMap.get("APPROVED") ?? 0,
      rejectedProducts: productMap.get("REJECTED") ?? 0,
      archivedProducts: productMap.get("ARCHIVED") ?? 0,
      totalOrders: [...orderMap.values()].reduce((a: number, b: number) => a + b, 0),
      paidOrders: orderMap.get("PAID") ?? 0,
      pendingOrders: orderMap.get("PENDING_PAYMENT") ?? 0,
      failedOrders: orderMap.get("FAILED") ?? 0,
      cancelledOrders: orderMap.get("CANCELLED") ?? 0,
      refundedOrders: orderMap.get("REFUNDED") ?? 0,
      verifiedGrossRevenue,
      currency: "USD",
    },
    charts: {
      monthlySales: monthlySales.map((r: any) => ({ ...fmtMonth(r), sales: r.sales })),
      monthlyRevenue: monthlyRevenue.map((r: any) => ({ ...fmtMonth(r), revenue: r.revenue })),
      userRegistrationStats: userRegs.map((r: any) => ({ ...fmtMonth(r), count: r.count })),
      productCategoryDistribution: categoryDist.map((r: any) => ({ categoryId: String(r.categoryId), categoryName: r.categoryName, productCount: r.productCount })),
    },
    topSellingProducts: topSelling,
    recentOrders: recentOrders.map((o: any) => ({ id: String(o._id), buyerId: String(o.buyerId), total: o.total, currency: o.currency, paymentStatus: o.paymentStatus, paidAt: o.paidAt ?? null, createdAt: o.createdAt ?? null })),
    recentUserRegistrations: recentUsers.map((u: any) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt ?? null })),
  };
}

export async function getSellerDashboard(sellerId: string) {
  if (!mongoose.isValidObjectId(sellerId)) throw createHttpError("Authentication required.", 401);
  const sid = oid(sellerId);
  const last12 = new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1);

  const [productCounts, salesAgg, monthly, bestSelling, recentOrders, ratingAgg] = await Promise.all([
    Product.aggregate([{ $match: { sellerId: sid } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sid } },
      { $group: { _id: null, unitsSold: { $sum: "$items.quantity" }, grossSales: { $sum: "$items.lineTotal" } } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID", paidAt: { $gte: last12 } } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sid } },
      { $group: { _id: monthExpr("paidAt"), sales: { $sum: "$items.quantity" }, grossSales: { $sum: "$items.lineTotal" } } },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sid } },
      { $group: { _id: "$items.productId", productName: { $first: "$items.productNameSnapshot" }, unitsSold: { $sum: "$items.quantity" }, grossSales: { $sum: "$items.lineTotal" } } },
      { $sort: { unitsSold: -1, grossSales: -1 } },
      { $limit: 5 },
      { $project: { _id: 0, productId: "$_id", productName: 1, unitsSold: 1, grossSales: 1 } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "PAID", "items.sellerId": sid } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 1, buyerId: 1, currency: 1, paymentStatus: 1, paidAt: 1, createdAt: 1,
          sellerItems: {
            $filter: { input: "$items", as: "item", cond: { $eq: ["$$item.sellerId", sid] } }
          }
        }
      },
      {
        $project: {
          _id: 1, buyerId: 1, currency: 1, paymentStatus: 1, paidAt: 1, createdAt: 1,
          sellerGrossTotal: { $sum: "$sellerItems.lineTotal" },
          sellerUnits: { $sum: "$sellerItems.quantity" },
        }
      }
    ]),
    // average rating across seller's products (visible reviews only)
    (async () => {
      const products = await Product.find({ sellerId: sid }).select("_id").lean();
      const ids = products.map((p: any) => p._id);
      if (ids.length === 0) return { averageRating: null, reviewCount: 0 };
      const agg = await Review.aggregate([
        { $match: { productId: { $in: ids }, visibilityStatus: "VISIBLE" } },
        { $group: { _id: null, averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },
      ]);
      return { averageRating: agg[0]?.averageRating ?? null, reviewCount: agg[0]?.reviewCount ?? 0 };
    })(),
  ]);

  const productMap = new Map(productCounts.map((r: any) => [r._id, r.count]));
  const grossSales = salesAgg[0]?.grossSales ?? 0;
  const unitsSold = salesAgg[0]?.unitsSold ?? 0;
  const money = calculateSellerMoney(grossSales);

  return {
    totals: {
      totalProducts: [...productMap.values()].reduce((a: number, b: number) => a + b, 0),
      approvedProducts: productMap.get("APPROVED") ?? 0,
      pendingProducts: productMap.get("PENDING") ?? 0,
      rejectedProducts: productMap.get("REJECTED") ?? 0,
      archivedProducts: productMap.get("ARCHIVED") ?? 0,
      totalSoldUnits: unitsSold,
      grossSales: money.grossSales,
      platformCommission: money.platformCommission,
      estimatedSellerEarnings: money.netEarnings,
      averageProductRating: typeof ratingAgg.averageRating === "number" ? Number(ratingAgg.averageRating.toFixed(2)) : null,
      reviewCount: ratingAgg.reviewCount,
      currency: "USD",
      commissionRate: PLATFORM_COMMISSION_RATE,
      sellerEarningRate: SELLER_EARNING_RATE,
    },
    charts: {
      monthlySales: monthly.map((r: any) => {
        const m = calculateSellerMoney(r.grossSales);
        return { year: r._id.year, month: r._id.month, label: `${r._id.year}-${String(r._id.month).padStart(2, "0")}`, unitsSold: r.sales, grossSales: m.grossSales, platformCommission: m.platformCommission, estimatedSellerEarnings: m.netEarnings };
      }),
    },
    bestSellingProducts: bestSelling,
    recentOrders: recentOrders.map((o: any) => ({ id: String(o._id), buyerId: String(o.buyerId), currency: o.currency, paymentStatus: o.paymentStatus, paidAt: o.paidAt ?? null, createdAt: o.createdAt ?? null, sellerGrossTotal: o.sellerGrossTotal ?? 0, sellerUnits: o.sellerUnits ?? 0 })),
  };
}

export async function getBuyerDashboard(buyerId: string) {
  if (!mongoose.isValidObjectId(buyerId)) throw createHttpError("Authentication required.", 401);
  const bid = oid(buyerId);

  const [orderAgg, paidCountAgg, downloadableAgg, reviewCount, recentPurchases] = await Promise.all([
    Order.aggregate([
      { $match: { buyerId: bid, paymentStatus: "PAID" } },
      { $group: { _id: null, totalPurchases: { $sum: 1 }, totalSpent: { $sum: "$total" } } },
    ]),
    Order.countDocuments({ buyerId: bid, paymentStatus: "PAID" }),
    Order.aggregate([
      { $match: { buyerId: bid, paymentStatus: "PAID" } },
      { $unwind: "$items" },
      { $group: { _id: { orderId: "$_id", productId: "$items.productId" } } },
      { $count: "count" },
    ]),
    Review.countDocuments({ buyerId: bid }),
    Order.find({ buyerId: bid }).sort({ createdAt: -1, _id: -1 }).limit(5).select("_id total currency paymentStatus paidAt createdAt items.productId items.productNameSnapshot items.lineTotal items.quantity").lean(),
  ]);

  return {
    totals: {
      totalPurchases: orderAgg[0]?.totalPurchases ?? 0,
      totalAmountSpent: orderAgg[0]?.totalSpent ?? 0,
      totalPaidOrders: paidCountAgg,
      downloadablePurchasedProducts: downloadableAgg[0]?.count ?? 0,
      totalReviewsSubmitted: reviewCount,
      currency: "USD",
    },
    recentPurchases: recentPurchases.map((o: any) => ({
      id: String(o._id),
      total: o.total,
      currency: o.currency,
      paymentStatus: o.paymentStatus,
      paidAt: o.paidAt ?? null,
      createdAt: o.createdAt ?? null,
      itemCount: (o.items ?? []).length,
      items: (o.items ?? []).slice(0, 5).map((it: any) => ({ productId: String(it.productId), productName: it.productNameSnapshot, quantity: it.quantity, lineTotal: it.lineTotal })),
    })),
    recentDownloads: [], // No reliable download-history model/events exist; returning empty to avoid fabricated data.
    notes: {
      recentDownloads: "No download history tracking is implemented; recentDownloads is empty to avoid fabricated data.",
    },
  };
}
