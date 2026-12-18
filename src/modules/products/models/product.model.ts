import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  MIME_TYPE_PATTERN,
  PRODUCT_FILE_TYPE_MAX_LENGTH,
  PRODUCT_FULL_DESCRIPTION_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_NAME_MIN_LENGTH,
  PRODUCT_PREVIEW_IMAGES_MAX_COUNT,
  PRODUCT_REJECTION_REASON_MAX_LENGTH,
  PRODUCT_SHORT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_TAGS_MAX_COUNT,
  PRODUCT_TAG_MAX_LENGTH,
  PRODUCT_TAG_PATTERN,
} from "../types/product.constants.js";
import {
  DEFAULT_PRODUCT_STATUS,
  PRODUCT_STATUSES,
} from "../types/product-status.js";

const productSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: PRODUCT_NAME_MIN_LENGTH,
      maxlength: PRODUCT_NAME_MAX_LENGTH,
    },

    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    shortDescription: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: PRODUCT_SHORT_DESCRIPTION_MAX_LENGTH,
    },

    fullDescription: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: PRODUCT_FULL_DESCRIPTION_MAX_LENGTH,
    },

    thumbnailFileId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    previewImageFileIds: {
      type: [Schema.Types.ObjectId],
      default: [],
      validate: {
        validator: (ids: unknown[]) =>
          Array.isArray(ids) &&
          ids.length <= PRODUCT_PREVIEW_IMAGES_MAX_COUNT &&
          new Set(ids.map((id) => String(id).toLowerCase())).size ===
            ids.length,
        message: `Preview images must contain at most ${PRODUCT_PREVIEW_IMAGES_MAX_COUNT} unique GridFS file IDs.`,
      },
    },

    digitalFileId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    regularPrice: {
      type: Number,
      required: true,
      validate: {
        validator: (value: number) =>
          Number.isFinite(value) && value > 0,
        message: "Regular price must be a positive number.",
      },
    },

    discountPrice: {
      type: Number,
      required: false,
      validate: {
        validator: (value: number | null | undefined) =>
          value == null || (Number.isFinite(value) && value > 0),
        message: "Discount price must be a positive number.",
      },
    },

    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (tags: string[]) =>
          Array.isArray(tags) &&
          tags.length <= PRODUCT_TAGS_MAX_COUNT &&
          tags.every(
            (tag) =>
              typeof tag === "string" &&
              tag.length > 0 &&
              tag.length <= PRODUCT_TAG_MAX_LENGTH &&
              PRODUCT_TAG_PATTERN.test(tag)
          ) &&
          new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length,
        message: `Tags must be unique, use valid characters, and contain at most ${PRODUCT_TAGS_MAX_COUNT} entries of up to ${PRODUCT_TAG_MAX_LENGTH} characters.`,
      },
    },

    fileType: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: PRODUCT_FILE_TYPE_MAX_LENGTH,
      match: MIME_TYPE_PATTERN,
    },

    fileSize: {
      type: Number,
      required: true,
      validate: {
        validator: (value: number) =>
          Number.isSafeInteger(value) && value > 0,
        message: "File size must be a positive integer byte count.",
      },
    },

    sellerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: [...PRODUCT_STATUSES],
      default: DEFAULT_PRODUCT_STATUS,
      required: true,
    },

    rejectionReason: {
      type: String,
      required: false,
      trim: true,
      maxlength: PRODUCT_REJECTION_REASON_MAX_LENGTH,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

productSchema.pre("validate", function () {
  if (
    this.status === "REJECTED" &&
    (typeof this.rejectionReason !== "string" ||
      this.rejectionReason.trim().length === 0)
  ) {
    this.invalidate(
      "rejectionReason",
      "A rejection reason is required when product status is REJECTED."
    );
  }

  if (
    this.discountPrice != null &&
    typeof this.regularPrice === "number" &&
    this.discountPrice >= this.regularPrice
  ) {
    this.invalidate(
      "discountPrice",
      "Discount price must be lower than regular price."
    );
  }
});

// Public storefront: only APPROVED products are exposed, sorted by newest.
productSchema.index(
  { status: 1, createdAt: -1 },
  { name: "products_status_createdAt" }
);

// Public storefront category filtering, always scoped by public status first.
productSchema.index(
  { status: 1, categoryId: 1, createdAt: -1 },
  { name: "products_status_category_createdAt" }
);

// Seller product management: ownership-scoped listing filtered by status.
productSchema.index(
  { sellerId: 1, status: 1, createdAt: -1 },
  { name: "products_seller_status_createdAt" }
);

export type ProductDocument = InferSchemaType<typeof productSchema>;

export const Product: Model<ProductDocument> =
  (mongoose.models.Product as Model<ProductDocument>) ||
  mongoose.model<ProductDocument>("Product", productSchema);
