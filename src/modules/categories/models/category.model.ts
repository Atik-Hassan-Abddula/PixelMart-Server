import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_SLUG_MAX_LENGTH,
  CATEGORY_SLUG_PATTERN,
} from "../types/category.constants.js";

const categorySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: CATEGORY_NAME_MIN_LENGTH,
      maxlength: CATEGORY_NAME_MAX_LENGTH,
    },

    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: CATEGORY_SLUG_MAX_LENGTH,
      match: CATEGORY_SLUG_PATTERN,
    },

    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

categorySchema.index(
  { slug: 1 },
  { unique: true, name: "categories_slug_unique" }
);

categorySchema.index(
  { isActive: 1, createdAt: -1 },
  { name: "categories_active_createdAt" }
);

export type CategoryDocument = InferSchemaType<typeof categorySchema>;

export const Category: Model<CategoryDocument> =
  (mongoose.models.Category as Model<CategoryDocument>) ||
  mongoose.model<CategoryDocument>("Category", categorySchema);
