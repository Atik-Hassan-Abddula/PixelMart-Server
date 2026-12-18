import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  DEFAULT_ORDER_CURRENCY,
  ORDER_CURRENCY_CODE_PATTERN,
  ORDER_ITEM_NAME_MAX_LENGTH,
  ORDER_MAX_ITEMS,
  ORDER_MAX_QUANTITY,
  ORDER_MIN_QUANTITY,
} from "../types/order.constants.js";
import {
  DEFAULT_ORDER_PAYMENT_STATUS,
  ORDER_PAYMENT_STATUSES,
} from "../types/order-status.js";

const orderItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    sellerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Immutable purchase snapshot (do not trust mutable product fields after checkout).
    productNameSnapshot: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: ORDER_ITEM_NAME_MAX_LENGTH,
    },

    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: false,
    },

    thumbnailFileId: {
      type: Schema.Types.ObjectId,
      required: false,
    },

    // Trusted purchased digital file reference (immutable snapshot for download entitlement).
    digitalFileId: {
      type: Schema.Types.ObjectId,
      required: false,
      default: null,
    },

    unitPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Unit price must be a positive number.",
      },
    },

    discountPrice: {
      type: Number,
      required: false,
      min: 0,
      validate: {
        validator: (value: number | null | undefined) =>
          value == null || (Number.isFinite(value) && value > 0),
        message: "Discount price must be a positive number.",
      },
    },

    effectivePrice: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Effective price must be a positive number.",
      },
    },

    quantity: {
      type: Number,
      required: true,
      min: ORDER_MIN_QUANTITY,
      max: ORDER_MAX_QUANTITY,
      default: ORDER_MIN_QUANTITY,
      validate: {
        validator: (value: number) => Number.isInteger(value) && value >= 1,
        message: "Quantity must be a positive integer.",
      },
    },

    lineTotal: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Line total must be a positive number.",
      },
    },
  },
  {
    _id: false,
    versionKey: false,
  }
);

function isMoneyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.000001;
}

const orderSchema = new Schema(
  {
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) =>
          Array.isArray(items) && items.length > 0 && items.length <= ORDER_MAX_ITEMS,
        message: `Order must contain between 1 and ${ORDER_MAX_ITEMS} items.`,
      },
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Subtotal must be a positive number.",
      },
    },

    total: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Total must be a positive number.",
      },
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: ORDER_CURRENCY_CODE_PATTERN,
      default: DEFAULT_ORDER_CURRENCY,
    },

    paymentStatus: {
      type: String,
      enum: [...ORDER_PAYMENT_STATUSES],
      required: true,
      default: DEFAULT_ORDER_PAYMENT_STATUS,
    },

    paidAt: {
      type: Date,
      required: false,
      default: null,
    },

    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      required: false,
      default: null,
    },

    // Server-generated idempotency key for checkout/order creation dedupe.
    checkoutIdempotencyKey: {
      type: String,
      required: false,
      trim: true,
      maxlength: 128,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

orderSchema.pre("validate", function () {
  if (this.paymentStatus === "PAID" && !this.paidAt) {
    this.invalidate("paidAt", "paidAt is required when payment status is PAID.");
  }

  if (this.paymentStatus !== "PAID" && this.paidAt) {
    this.invalidate("paidAt", "paidAt is only allowed when payment status is PAID.");
  }

  if (Array.isArray(this.items)) {
    for (let index = 0; index < this.items.length; index += 1) {
      const item = this.items[index];
      if (!item) continue;

      if (
        item.discountPrice != null &&
        item.discountPrice >= item.unitPrice
      ) {
        this.invalidate(
          `items.${index}.discountPrice`,
          "Discount price must be lower than unit price."
        );
      }

      const expectedEffective = item.discountPrice ?? item.unitPrice;
      if (!isMoneyEqual(item.effectivePrice, expectedEffective)) {
        this.invalidate(
          `items.${index}.effectivePrice`,
          "Effective price must match the discounted or unit price snapshot."
        );
      }

      const expectedLineTotal = item.effectivePrice * item.quantity;
      if (!isMoneyEqual(item.lineTotal, expectedLineTotal)) {
        this.invalidate(
          `items.${index}.lineTotal`,
          "Line total must match effective price times quantity."
        );
      }
    }

    const computedSubtotal = this.items.reduce(
      (sum, item) => sum + (item?.lineTotal ?? 0),
      0
    );

    if (!isMoneyEqual(this.subtotal, computedSubtotal)) {
      this.invalidate("subtotal", "Subtotal must match the sum of item line totals.");
    }

    if (!isMoneyEqual(this.total, this.subtotal)) {
      this.invalidate("total", "Total must match subtotal for digital product orders.");
    }
  }
});

orderSchema.index({ buyerId: 1, createdAt: -1 }, { name: "orders_buyer_createdAt" });
orderSchema.index({ paymentStatus: 1, createdAt: -1 }, { name: "orders_paymentStatus_createdAt" });
orderSchema.index({ "items.productId": 1, paymentStatus: 1 }, { name: "orders_items_product_paymentStatus" });
orderSchema.index({ "items.sellerId": 1, paymentStatus: 1 }, { name: "orders_items_seller_paymentStatus" });
orderSchema.index({ "items.sellerId": 1, createdAt: -1 }, { name: "orders_items_seller_createdAt" });
orderSchema.index(
  { buyerId: 1, checkoutIdempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { checkoutIdempotencyKey: { $type: "string" } },
    name: "orders_buyer_checkoutIdempotencyKey_unique",
  }
);

export type OrderItemDocument = InferSchemaType<typeof orderItemSchema>;
export type OrderDocument = InferSchemaType<typeof orderSchema>;

export const Order: Model<OrderDocument> =
  (mongoose.models.Order as Model<OrderDocument>) ||
  mongoose.model<OrderDocument>("Order", orderSchema);
