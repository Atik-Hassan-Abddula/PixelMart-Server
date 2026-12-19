import mongoose from "mongoose";
import { orderRepository } from "../repositories/order.repository.js";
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
};

function toSellerOrderDto(order: OrderLike, sellerId: string) {
  const sellerItems = (order.items ?? []).filter(
    (item) => String(item.sellerId ?? "") === sellerId,
  );

  const sellerGrossTotal = sellerItems.reduce((sum, item) => sum + Number(item.lineTotal ?? 0), 0);
  const sellerUnits = sellerItems.reduce((sum, item) => sum + Number(item.quantity ?? 0), 0);

  return {
    id: String(order._id ?? ""),
    buyerId: String(order.buyerId ?? ""), // minimum buyer info
    currency: String(order.currency ?? "USD"),
    paymentStatus: String(order.paymentStatus ?? ""),
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt ?? null,
    updatedAt: order.updatedAt ?? null,
    sellerGrossTotal,
    sellerUnits,
    itemCount: sellerItems.length,
    items: sellerItems.map((item) => ({
      productId: String(item.productId ?? ""),
      productNameSnapshot: String(item.productNameSnapshot ?? ""),
      unitPrice: Number(item.unitPrice ?? 0),
      discountPrice: item.discountPrice == null ? null : Number(item.discountPrice),
      effectivePrice: Number(item.effectivePrice ?? 0),
      quantity: Number(item.quantity ?? 0),
      lineTotal: Number(item.lineTotal ?? 0),
      // Intentionally omitted: sellerId (implicit), digitalFileId, thumbnailFileId, categoryId private/storage refs.
    })),
  };
}

export async function listSellerOrders(sellerIdRaw: string, query: SellerOrderListQuery) {
  const sellerId = assertSellerId(sellerIdRaw);
  const { orders, total } = await orderRepository.findSellerOrdersPaginated({
    sellerId,
    page: query.page,
    limit: query.limit,
    ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
  });

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  return {
    orders: (orders as unknown as OrderLike[]).map((order) => toSellerOrderDto(order, sellerId)),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}
