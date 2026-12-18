import { orderRepository } from "../repositories/order.repository.js";
import type { OrderPaymentStatus } from "../types/order-status.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function toOrderDto(order: any) {
  return {
    id: order._id?.toString?.() ?? String(order._id),
    buyerId: order.buyerId?.toString?.() ?? String(order.buyerId),
    items: (order.items ?? []).map((item: any) => ({
      productId: item.productId?.toString?.() ?? String(item.productId),
      sellerId: item.sellerId?.toString?.() ?? String(item.sellerId),
      productNameSnapshot: item.productNameSnapshot,
      categoryId: item.categoryId ? String(item.categoryId) : null,
      unitPrice: item.unitPrice,
      discountPrice: item.discountPrice ?? null,
      effectivePrice: item.effectivePrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    subtotal: order.subtotal,
    total: order.total,
    currency: order.currency,
    paymentStatus: order.paymentStatus,
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt ?? null,
    updatedAt: order.updatedAt ?? null,
  };
}

export async function listMyOrders(buyerId: string, query: { page: number; limit: number; paymentStatus?: OrderPaymentStatus }) {
  if (!buyerId) throw createHttpError("Authentication required.", 401);
  const { orders, total } = await orderRepository.findByBuyerIdPaginated({
    buyerId,
    page: query.page,
    limit: query.limit,
    ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
  });
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  return {
    orders: orders.map(toOrderDto),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}
