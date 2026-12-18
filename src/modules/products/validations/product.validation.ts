import { z } from "zod";
import {
  MIME_TYPE_PATTERN,
  OBJECT_ID_PATTERN,
  PRODUCT_FILE_TYPE_MAX_LENGTH,
  PRODUCT_FULL_DESCRIPTION_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_NAME_MIN_LENGTH,
  PRODUCT_PREVIEW_IMAGES_MAX_COUNT,
  PRODUCT_SHORT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_TAGS_MAX_COUNT,
  PRODUCT_TAG_MAX_LENGTH,
  PRODUCT_TAG_PATTERN,
} from "../types/product.constants.js";

const categoryIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_PATTERN, "Invalid category ID.");

const gridfsStorageIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_PATTERN, "Invalid GridFS storage ID.");

const nameSchema = z
  .string()
  .trim()
  .min(
    PRODUCT_NAME_MIN_LENGTH,
    `Product name must be at least ${PRODUCT_NAME_MIN_LENGTH} characters long.`
  )
  .max(
    PRODUCT_NAME_MAX_LENGTH,
    `Product name cannot exceed ${PRODUCT_NAME_MAX_LENGTH} characters.`
  );

const shortDescriptionSchema = z
  .string()
  .trim()
  .min(1, "Short description is required.")
  .max(
    PRODUCT_SHORT_DESCRIPTION_MAX_LENGTH,
    `Short description cannot exceed ${PRODUCT_SHORT_DESCRIPTION_MAX_LENGTH} characters.`
  );

const fullDescriptionSchema = z
  .string()
  .trim()
  .min(1, "Full description is required.")
  .max(
    PRODUCT_FULL_DESCRIPTION_MAX_LENGTH,
    `Full description cannot exceed ${PRODUCT_FULL_DESCRIPTION_MAX_LENGTH} characters.`
  );

const previewImageFileIdsSchema = z
  .array(gridfsStorageIdSchema)
  .max(
    PRODUCT_PREVIEW_IMAGES_MAX_COUNT,
    `A product can have at most ${PRODUCT_PREVIEW_IMAGES_MAX_COUNT} preview images.`
  )
  .refine(
    (ids) =>
      new Set(ids.map((id) => id.toLowerCase())).size === ids.length,
    "Preview image file IDs must be unique."
  );

const regularPriceSchema = z
  .number()
  .refine(Number.isFinite, "Regular price must be a finite number.")
  .positive("Regular price must be greater than 0.");

const discountPriceSchema = z
  .number()
  .refine(Number.isFinite, "Discount price must be a finite number.")
  .positive("Discount price must be greater than 0.");

const tagSchema = z
  .string()
  .trim()
  .min(1, "Tag cannot be empty.")
  .max(
    PRODUCT_TAG_MAX_LENGTH,
    `Tag cannot exceed ${PRODUCT_TAG_MAX_LENGTH} characters.`
  )
  .regex(
    PRODUCT_TAG_PATTERN,
    "Tags may contain only letters, numbers, spaces, hyphens, and underscores, and must start with a letter or number."
  );

const tagsSchema = z
  .array(tagSchema)
  .max(
    PRODUCT_TAGS_MAX_COUNT,
    `A product can have at most ${PRODUCT_TAGS_MAX_COUNT} tags.`
  )
  .refine(
    (tags) =>
      new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length,
    "Tags must be unique."
  );

const fileTypeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "File type is required.")
  .max(
    PRODUCT_FILE_TYPE_MAX_LENGTH,
    `File type cannot exceed ${PRODUCT_FILE_TYPE_MAX_LENGTH} characters.`
  )
  .regex(MIME_TYPE_PATTERN, "File type must be a valid MIME type.");

const fileSizeSchema = z
  .number()
  .int("File size must be a whole number of bytes.")
  .positive("File size must be greater than 0.")
  .refine(Number.isSafeInteger, "File size is out of range.");

export function isDiscountPriceValid(
  regularPrice: number,
  discountPrice: number | null | undefined
): boolean {
  return (
    discountPrice == null ||
    (Number.isFinite(discountPrice) &&
      discountPrice > 0 &&
      discountPrice < regularPrice)
  );
}

const createProductBaseSchema = z
  .object({
    name: nameSchema,
    categoryId: categoryIdSchema,
    shortDescription: shortDescriptionSchema,
    fullDescription: fullDescriptionSchema,
    thumbnailFileId: gridfsStorageIdSchema,
    previewImageFileIds: previewImageFileIdsSchema.optional().default([]),
    digitalFileId: gridfsStorageIdSchema,
    regularPrice: regularPriceSchema,
    discountPrice: discountPriceSchema.optional(),
    tags: tagsSchema.optional().default([]),
    fileType: fileTypeSchema,
    fileSize: fileSizeSchema,
  })
  .strict();

/**
 * Seller-facing create input. Seller identity, status, rejection fields and
 * timestamps are intentionally absent and rejected by strict validation.
 */
export const createProductSchema = createProductBaseSchema.superRefine(
  (data, ctx) => {
    if (
      data.discountPrice !== undefined &&
      !isDiscountPriceValid(data.regularPrice, data.discountPrice)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["discountPrice"],
        message: "Discount price must be lower than regular price.",
      });
    }
  }
);

export type CreateProductInput = z.infer<typeof createProductSchema>;

const updateProductBaseSchema = z
  .object({
    name: nameSchema.optional(),
    categoryId: categoryIdSchema.optional(),
    shortDescription: shortDescriptionSchema.optional(),
    fullDescription: fullDescriptionSchema.optional(),
    thumbnailFileId: gridfsStorageIdSchema.optional(),
    previewImageFileIds: previewImageFileIdsSchema.optional(),
    digitalFileId: gridfsStorageIdSchema.optional(),
    regularPrice: regularPriceSchema.optional(),
    discountPrice: discountPriceSchema.optional(),
    tags: tagsSchema.optional(),
    fileType: fileTypeSchema.optional(),
    fileSize: fileSizeSchema.optional(),
  })
  .strict();

/**
 * Seller-facing update input. Also rejects client-supplied sellerId, status
 * and rejectionReason. If only one price field is supplied, the service layer
 * must validate it against the persisted counterpart and reset status.
 */
export const updateProductSchema = updateProductBaseSchema.superRefine(
  (data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: "At least one product field must be provided.",
      });
    }

    if (
      data.regularPrice !== undefined &&
      data.discountPrice !== undefined &&
      !isDiscountPriceValid(data.regularPrice, data.discountPrice)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["discountPrice"],
        message: "Discount price must be lower than regular price.",
      });
    }
  }
);

export type UpdateProductInput = z.infer<typeof updateProductSchema>;
