import mongoose from "mongoose";
import { Order } from "../models/order.model.js";
import type { OrderPaymentStatus } from "../types/order-status.js";

export interface OrderItemCreateData {
  productId: string;
  sellerId: string;
  productNameSnapshot: string;
  categoryId?: string | null;
  thumbnailFileId?: string | null;
  digitalFileId?: string | null;
  unitPrice: number;
  discountPrice?: number | null;
  effectivePrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderCreateData {
  buyerId: string;
  items: OrderItemCreateData[];
  subtotal: number;
  total: number;
  currency: string;
  paymentStatus: OrderPaymentStatus;
  checkoutIdempotencyKey?: string | null;
}

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

export const orderRepository = {
  async create(data: OrderCreateData) {
    return Order.create({
      buyerId: data.buyerId,
      items: data.items,
      subtotal: data.subtotal,
      total: data.total,
      currency: data.currency,
      paymentStatus: data.paymentStatus,
      checkoutIdempotencyKey: data.checkoutIdempotencyKey ?? null,
      paidAt: null,
      paymentId: null,
    });
  },

  async findById(orderId: string) {
    if (!isValidObjectId(orderId)) return null;
    return Order.findById(orderId);
  },

  async findByIdAndBuyerId(orderId: string, buyerId: string) {
    if (!isValidObjectId(orderId) || !isValidObjectId(buyerId)) return null;
    return Order.findOne({ _id: orderId, buyerId });
  },

  async findByBuyerIdPaginated(options: {
    buyerId: string;
    page: number;
    limit: number;
    paymentStatus?: OrderPaymentStatus;
  }) {
    if (!isValidObjectId(options.buyerId)) {
      return { orders: [], total: 0 };
    }

    const filter: Record<string, unknown> = { buyerId: options.buyerId };
    if (options.paymentStatus) {
      filter.paymentStatus = options.paymentStatus;
    }

    const skip = (options.page - 1) * options.limit;
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Order.countDocuments(filter),
    ]);

    return { orders, total };
  },

  async findByPaymentStatus(options: {
    paymentStatus: OrderPaymentStatus;
    page: number;
    limit: number;
  }) {
    const filter = { paymentStatus: options.paymentStatus };
    const skip = (options.page - 1) * options.limit;
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Order.countDocuments(filter),
    ]);

    return { orders, total };
  },

  async findByBuyerAndProductId(buyerId: string, productId: string) {
    if (!isValidObjectId(buyerId) || !isValidObjectId(productId)) return null;
    return Order.findOne({
      buyerId,
      "items.productId": productId,
    }).sort({ createdAt: -1, _id: -1 });
  },

  async findPaidByBuyerAndProductId(buyerId: string, productId: string) {
    if (!isValidObjectId(buyerId) || !isValidObjectId(productId)) return null;
    return Order.findOne({
      buyerId,
      paymentStatus: "PAID",
      "items.productId": productId,
    }).sort({ createdAt: -1, _id: -1 });
  },

  async findByBuyerAndCheckoutIdempotencyKey(
    buyerId: string,
    checkoutIdempotencyKey: string
  ) {
    if (!isValidObjectId(buyerId) || !checkoutIdempotencyKey.trim()) return null;
    return Order.findOne({ buyerId, checkoutIdempotencyKey });
  },

  async transitionPaymentStatus(options: {
    orderId: string;
    buyerId?: string;
    expectedStatus: OrderPaymentStatus;
    nextStatus: OrderPaymentStatus;
    paidAt?: Date | null;
    paymentId?: string | null;
  }) {
    if (!isValidObjectId(options.orderId)) return null;
    if (options.buyerId && !isValidObjectId(options.buyerId)) return null;
    if (options.paymentId && !isValidObjectId(options.paymentId)) return null;

    const filter: Record<string, unknown> = {
      _id: options.orderId,
      paymentStatus: options.expectedStatus,
    };
    if (options.buyerId) {
      filter.buyerId = options.buyerId;
    }

    const update: Record<string, unknown> = {
      paymentStatus: options.nextStatus,
    };

    if (options.paidAt !== undefined) {
      update.paidAt = options.paidAt;
    }
    if (options.paymentId !== undefined) {
      update.paymentId = options.paymentId;
    }

    return Order.findOneAndUpdate(
      filter,
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  async linkPayment(options: {
    orderId: string;
    buyerId?: string;
    paymentId: string;
    expectedPaymentStatus?: OrderPaymentStatus;
  }) {
    if (!isValidObjectId(options.orderId) || !isValidObjectId(options.paymentId)) {
      return null;
    }
    if (options.buyerId && !isValidObjectId(options.buyerId)) return null;

    const filter: Record<string, unknown> = { _id: options.orderId };
    if (options.buyerId) filter.buyerId = options.buyerId;
    if (options.expectedPaymentStatus) {
      filter.paymentStatus = options.expectedPaymentStatus;
    }

    return Order.findOneAndUpdate(
      filter,
      { $set: { paymentId: options.paymentId } },
      { new: true, runValidators: true }
    );
  },

  async findOrdersReferencingStorageIds(
    storageIds: string[],
    paymentStatuses: OrderPaymentStatus[] = ["PENDING_PAYMENT", "PAID"]
  ) {
    const validIds = storageIds.filter((id) => isValidObjectId(id));
    if (validIds.length === 0) {
      return [];
    }

    return Order.find({
      paymentStatus: { $in: paymentStatuses },
      $or: [
        { "items.digitalFileId": { $in: validIds } },
        { "items.thumbnailFileId": { $in: validIds } },
      ],
    })
      .select("_id items.digitalFileId items.thumbnailFileId paymentStatus")
      .lean();
  },

  async findAdminPaginated(options: {
    page: number;
    limit: number;
    paymentStatus?: OrderPaymentStatus | undefined;
    orderId?: string | undefined;
    buyerIds?: string[] | undefined;
    from?: Date | undefined;
    to?: Date | undefined;
  }) {
    const filter: Record<string, unknown> = {};
    if (options.paymentStatus) filter.paymentStatus = options.paymentStatus;
    if (options.orderId && isValidObjectId(options.orderId)) filter._id = options.orderId;
    if (options.buyerIds) {
      const valid = options.buyerIds.filter((id) => isValidObjectId(id));
      filter.buyerId = valid.length === 1 ? valid[0] : { $in: valid };
    }
    if (options.from || options.to) {
      const createdAt: Record<string, Date> = {};
      if (options.from) createdAt.$gte = options.from;
      if (options.to) createdAt.$lte = options.to;
      filter.createdAt = createdAt;
    }
    const skip = (options.page - 1) * options.limit;
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Order.countDocuments(filter),
    ]);
    return { orders, total };
  },

  async findSellerOrdersPaginated(options: {
    sellerId: string;
    page: number;
    limit: number;
    paymentStatus?: OrderPaymentStatus | undefined;
    orderId?: string | undefined;
    buyerIds?: string[] | undefined;
    from?: Date | undefined;
    to?: Date | undefined;
  }) {
    if (!isValidObjectId(options.sellerId)) return { orders: [], total: 0 };
    const sellerObjectId = new mongoose.Types.ObjectId(options.sellerId);
    const filter: Record<string, unknown> = { "items.sellerId": sellerObjectId };
    if (options.paymentStatus) filter.paymentStatus = options.paymentStatus;
    if (options.orderId && isValidObjectId(options.orderId)) filter._id = options.orderId;
    if (options.buyerIds) {
      const validBuyerIds = options.buyerIds.filter((id) => isValidObjectId(id));
      // Empty buyerIds means search matched no buyers; force no results.
      filter.buyerId = validBuyerIds.length === 1 ? validBuyerIds[0] : { $in: validBuyerIds };
    }
    if (options.from || options.to) {
      const createdAt: Record<string, Date> = {};
      if (options.from) createdAt.$gte = options.from;
      if (options.to) createdAt.$lte = options.to;
      filter.createdAt = createdAt;
    }
    const skip = (options.page - 1) * options.limit;
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Order.countDocuments(filter),
    ]);
    return { orders, total };
  },

  async findSellerOrderById(options: { sellerId: string; orderId: string }) {
    if (!isValidObjectId(options.sellerId) || !isValidObjectId(options.orderId)) return null;
    return Order.findOne({
      _id: options.orderId,
      "items.sellerId": new mongoose.Types.ObjectId(options.sellerId),
    }).lean();
  },

  async aggregateSellerSales(options: {
    sellerId: string;
    paymentStatus: OrderPaymentStatus;
    from?: Date | undefined;
    to?: Date | undefined;
  }) {
    if (!isValidObjectId(options.sellerId)) return { grossSales: 0, unitsSold: 0, orderCount: 0 };
    const sellerObjectId = new mongoose.Types.ObjectId(options.sellerId);
    const match: Record<string, unknown> = { paymentStatus: options.paymentStatus, "items.sellerId": sellerObjectId };
    const dateField = options.paymentStatus === "PAID" ? "paidAt" : "createdAt";
    if (options.from || options.to) {
      const range: Record<string, Date> = {};
      if (options.from) range.$gte = options.from;
      if (options.to) range.$lte = options.to;
      match[dateField] = range;
    }
    const rows = await Order.aggregate([
      { $match: match },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerObjectId } },
      {
        $group: {
          _id: "$_id",
          orderGross: { $sum: "$items.lineTotal" },
          orderUnits: { $sum: "$items.quantity" },
        },
      },
      {
        $group: {
          _id: null,
          grossSales: { $sum: "$orderGross" },
          unitsSold: { $sum: "$orderUnits" },
          orderCount: { $sum: 1 },
        },
      },
    ]);
    return {
      grossSales: rows[0]?.grossSales ?? 0,
      unitsSold: rows[0]?.unitsSold ?? 0,
      orderCount: rows[0]?.orderCount ?? 0,
    };
  },

  async countSellerUniqueCustomers(sellerId: string) {
    if (!isValidObjectId(sellerId)) return 0;
    const sellerObjectId = new mongoose.Types.ObjectId(sellerId);
    const rows = await Order.aggregate([
      { $match: { "items.sellerId": sellerObjectId } },
      { $group: { _id: "$buyerId" } },
      { $count: "count" },
    ]);
    return Number(rows[0]?.count ?? 0);
  },

  async findDistinctBuyerIdsByPaidProduct(productId: string): Promise<string[]> {
    if (!isValidObjectId(productId)) return [];
    const rows = await Order.aggregate([
      { $match: { paymentStatus: "PAID", "items.productId": new mongoose.Types.ObjectId(productId) } },
      { $group: { _id: "$buyerId" } },
      { $project: { _id: 1 } },
    ]);
    return rows.map((r: { _id: unknown }) => String(r._id));
  },
};
