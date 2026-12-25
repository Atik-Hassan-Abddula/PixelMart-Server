import mongoose from "mongoose";
import { productRepository } from "../repositories/product.repository.js";
import { getActiveCategoryById } from "../../categories/services/category.service.js";
import {
  verifyProductStorageReferences,
} from "./product-storage.service.js";
import { deleteObject } from "../../../services/storage/storage.service.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { notifyProductUpdated, safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyProductArchived,
  notifyProductDeleted,
  notifyProductSubmitted,
  notifySellerProductUpdated,
} from "../../notifications/services/notification.events.js";
import {
  getSellerProductUpdateReset,
  type ProductStatus,
} from "../types/product-status.js";
import type {
  CreateProductInput,
  UpdateProductInput,
} from "../validations/product.validation.js";

interface ProductRecord {
  _id: { toString(): string };
  name: string;
  categoryId: { toString(): string };
  shortDescription: string;
  fullDescription: string;
  thumbnailFileId: { toString(): string };
  previewImageFileIds?: Array<{ toString(): string }>;
  digitalFileId: { toString(): string };
  regularPrice: number;
  discountPrice?: number | null;
  tags?: string[];
  fileType: string;
  fileSize: number;
  sellerId: { toString(): string };
  status: ProductStatus;
  rejectionReason?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface SellerProductDto {
  id: string;
  name: string;
  categoryId: string;
  shortDescription: string;
  fullDescription: string;
  thumbnailFileId: string;
  previewImageFileIds: string[];
  digitalFileId: string;
  regularPrice: number;
  discountPrice: number | null;
  tags: string[];
  fileType: string;
  fileSize: number;
  sellerId: string;
  status: ProductStatus;
  rejectionReason: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function getValidProductId(productId: string): string {
  if (!mongoose.isValidObjectId(productId)) {
    throw createHttpError("Invalid product ID.", 400);
  }

  return productId;
}

function toSellerProductDto(product: ProductRecord): SellerProductDto {
  return {
    id: product._id.toString(),
    name: product.name,
    categoryId: product.categoryId.toString(),
    shortDescription: product.shortDescription,
    fullDescription: product.fullDescription,
    thumbnailFileId: product.thumbnailFileId.toString(),
    previewImageFileIds: (product.previewImageFileIds ?? []).map((id) =>
      id.toString()
    ),
    digitalFileId: product.digitalFileId.toString(),
    regularPrice: product.regularPrice,
    discountPrice: product.discountPrice ?? null,
    tags: [...(product.tags ?? [])],
    fileType: product.fileType,
    fileSize: product.fileSize,
    sellerId: product.sellerId.toString(),
    status: product.status,
    rejectionReason: product.rejectionReason ?? null,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };
}

function normalizeDiscountPrice(
  regularPrice: number,
  discountPrice: number | null | undefined
): number | null {
  if (discountPrice == null) {
    return null;
  }

  if (!Number.isFinite(discountPrice) || discountPrice <= 0) {
    throw createHttpError("Discount price must be greater than 0.", 400);
  }

  if (discountPrice >= regularPrice) {
    throw createHttpError(
      "Discount price must be lower than regular price.",
      400
    );
  }

  return discountPrice;
}

function getAllProductStorageIds(product: {
  thumbnailFileId: { toString(): string };
  previewImageFileIds?: Array<{ toString(): string }>;
  digitalFileId: { toString(): string };
}): string[] {
  return [
    product.thumbnailFileId.toString(),
    ...(product.previewImageFileIds ?? []).map((id) => id.toString()),
    product.digitalFileId.toString(),
  ];
}



export async function createSellerProduct(
  sellerId: string,
  input: CreateProductInput
): Promise<SellerProductDto> {
  await getActiveCategoryById(input.categoryId);

  const verifiedStorage = await verifyProductStorageReferences(sellerId, {
    thumbnailFileId: input.thumbnailFileId,
    previewImageFileIds: input.previewImageFileIds ?? [],
    digitalFileId: input.digitalFileId,
  });

  const regularPrice = input.regularPrice;
  const discountPrice = normalizeDiscountPrice(
    regularPrice,
    input.discountPrice
  );

  const product = await productRepository.create({
    name: input.name.trim(),
    categoryId: input.categoryId,
    shortDescription: input.shortDescription.trim(),
    fullDescription: input.fullDescription.trim(),
    thumbnailFileId: verifiedStorage.thumbnail.storageId,
    previewImageFileIds: verifiedStorage.previewImages.map(
      (file) => file.storageId
    ),
    digitalFileId: verifiedStorage.digitalFile.storageId,
    regularPrice,
    discountPrice,
    tags: input.tags ?? [],
    fileType: verifiedStorage.fileType,
    fileSize: verifiedStorage.fileSize,
    sellerId,
    status: "PENDING",
    rejectionReason: null,
  });

  await safeNotify("product submitted notifications", () =>
    notifyProductSubmitted({
      productId: product._id.toString(),
      productName: product.name,
      sellerId,
      createdAt: (product.createdAt ?? new Date()) as Date,
    })
  );

  return toSellerProductDto(product);
}

export async function listSellerProducts(
  sellerId: string
): Promise<SellerProductDto[]> {
  const products = await productRepository.findAllBySeller(sellerId);
  return products.map((product) => toSellerProductDto(product));
}

export async function getSellerProduct(
  sellerId: string,
  productId: string
): Promise<SellerProductDto> {
  const validProductId = getValidProductId(productId);
  const product = await productRepository.findByIdForSeller(
    validProductId,
    sellerId
  );

  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  return toSellerProductDto(product);
}

export async function updateSellerProduct(
  sellerId: string,
  productId: string,
  input: UpdateProductInput
): Promise<SellerProductDto> {
  const validProductId = getValidProductId(productId);
  const product = await productRepository.findByIdForSeller(
    validProductId,
    sellerId
  );

  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  const nextCategoryId = input.categoryId ?? product.categoryId.toString();
  if (input.categoryId !== undefined) {
    await getActiveCategoryById(input.categoryId);
  }

  const nextThumbnailFileId =
    input.thumbnailFileId ?? product.thumbnailFileId.toString();
  const nextPreviewImageFileIds =
    input.previewImageFileIds ??
    (product.previewImageFileIds ?? []).map((id: { toString(): string }) =>
      id.toString()
    );
  const nextDigitalFileId =
    input.digitalFileId ?? product.digitalFileId.toString();

  // Always verify GridFS references server-side and use authoritative metadata.
  // This also prevents client-supplied fileType/fileSize from being persisted.
  const verifiedStorage = await verifyProductStorageReferences(sellerId, {
    thumbnailFileId: nextThumbnailFileId,
    previewImageFileIds: nextPreviewImageFileIds,
    digitalFileId: nextDigitalFileId,
  });

  const verifiedThumbnailId = verifiedStorage.thumbnail.storageId;
  const verifiedPreviewIds = verifiedStorage.previewImages.map(
    (file) => file.storageId
  );
  const verifiedDigitalId = verifiedStorage.digitalFile.storageId;
  const nextFileType = verifiedStorage.fileType;
  const nextFileSize = verifiedStorage.fileSize;

  const nextRegularPrice = input.regularPrice ?? product.regularPrice;
  const hasDiscountPrice = Object.prototype.hasOwnProperty.call(
    input,
    "discountPrice"
  );
  const nextDiscountPrice = normalizeDiscountPrice(
    nextRegularPrice,
    hasDiscountPrice ? input.discountPrice : product.discountPrice
  );

  // Important product information changed by seller: reset moderation state.
  const reset = getSellerProductUpdateReset();

  product.name = input.name?.trim() ?? product.name;
  product.categoryId = new mongoose.Types.ObjectId(nextCategoryId) as never;
  product.shortDescription =
    input.shortDescription?.trim() ?? product.shortDescription;
  product.fullDescription =
    input.fullDescription?.trim() ?? product.fullDescription;
  product.thumbnailFileId = new mongoose.Types.ObjectId(
    verifiedThumbnailId
  ) as never;
  product.previewImageFileIds = verifiedPreviewIds.map(
    (id) => new mongoose.Types.ObjectId(id)
  ) as never;
  product.digitalFileId = new mongoose.Types.ObjectId(
    verifiedDigitalId
  ) as never;
  product.regularPrice = nextRegularPrice;
  product.discountPrice = nextDiscountPrice as never;
  product.tags = (input.tags ?? product.tags ?? []) as never;
  // Authoritative metadata from GridFS (or unchanged persisted values).
  product.fileType = nextFileType;
  product.fileSize = nextFileSize;
  product.status = reset.status;
  product.rejectionReason = reset.rejectionReason as never;

  // Run async document validation for cross-field rules before persisting.
  await product.validate();
  const saved = (await product.save()) as unknown as ProductRecord;

  const notificationUpdatedAt = (saved.updatedAt ?? new Date()) as Date;

  // Notify eligible purchasers after a successful update. Do not fail the update if notifications fail.
  try {
    await notifyProductUpdated({
      productId: validProductId,
      productName: saved.name,
      actorUserId: sellerId,
      updatedAt: notificationUpdatedAt,
    });
  } catch (error) {
    console.error("Product update succeeded but notification delivery failed.", {
      productId: validProductId,
      sellerId,
      error,
    });
  }

  // Confirm the update/resubmission to the seller as well (deduplicated by event key).
  await safeNotify("seller product updated confirmation", () =>
    notifySellerProductUpdated({
      productId: validProductId,
      productName: saved.name,
      sellerId,
      updatedAt: notificationUpdatedAt,
    })
  );

  return toSellerProductDto(saved);
}

export async function archiveSellerProduct(
  sellerId: string,
  productId: string
): Promise<SellerProductDto> {
  const validProductId = getValidProductId(productId);
  const product = await productRepository.findByIdForSeller(validProductId, sellerId);

  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  if (product.status === "ARCHIVED") {
    throw createHttpError("Product is already archived.", 409);
  }

  if (
    product.status !== "PENDING" &&
    product.status !== "APPROVED" &&
    product.status !== "REJECTED"
  ) {
    throw createHttpError("Product cannot be archived in its current state.", 409);
  }

  product.status = "ARCHIVED";
  product.rejectionReason = null as never;
  await product.validate();
  const saved = (await product.save()) as unknown as ProductRecord;

  const updatedAt = (saved.updatedAt ?? new Date()) as Date;
  await safeNotify("product archived notifications", async () => {
    const affectedBuyerIds = await orderRepository.findDistinctBuyerIdsByPaidProduct(validProductId);
    await notifyProductArchived({
      productId: validProductId,
      productName: saved.name,
      sellerId,
      actorUserId: sellerId,
      actorRole: "SELLER",
      updatedAt,
      affectedBuyerIds,
    });
  });

  return toSellerProductDto(saved);
}

export async function deleteSellerProduct(
  sellerId: string,
  productId: string
): Promise<{ id: string; deleted: boolean }> {
  const validProductId = getValidProductId(productId);
  const product = await productRepository.findByIdForSeller(
    validProductId,
    sellerId
  );

  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  const productNameSnapshot = product.name;
  const storageIds = [
    ...new Set(getAllProductStorageIds(product).map((id) => id.toLowerCase())),
  ];

  const [referencingProducts, referencingOrders] = await Promise.all([
    productRepository.findReferencesToStorageIds(storageIds, validProductId),
    orderRepository.findOrdersReferencingStorageIds(storageIds, [
      "PENDING_PAYMENT",
      "PAID",
    ]),
  ]);

  const referencedByOther = new Set<string>();
  for (const other of referencingProducts) {
    for (const id of getAllProductStorageIds(other as never)) {
      referencedByOther.add(id.toLowerCase());
    }
  }

  // Preserve files referenced by pending/paid order snapshots (checkout + purchases).
  for (const order of referencingOrders as Array<{
    items?: Array<{ digitalFileId?: unknown; thumbnailFileId?: unknown }>;
  }>) {
    for (const item of order.items ?? []) {
      const refs = [item.digitalFileId, item.thumbnailFileId];
      for (const ref of refs) {
        if (ref) referencedByOther.add(String(ref).toLowerCase());
      }
    }
  }

  const deleted = await productRepository.deleteByIdForSeller(
    validProductId,
    sellerId
  );

  if (!deleted) {
    throw createHttpError("Product not found.", 404);
  }

  await safeNotify("product deleted notifications", async () => {
    const affectedBuyerIds = await orderRepository.findDistinctBuyerIdsByPaidProduct(validProductId);
    await notifyProductDeleted({
      productId: validProductId,
      productName: productNameSnapshot,
      sellerId,
      affectedBuyerIds,
    });
  });

  // Delete only GridFS files that are not referenced by any other product.
  const deletableIds = storageIds.filter((id) => !referencedByOther.has(id));

  for (const storageId of deletableIds) {
    try {
      await deleteObject(storageId);
    } catch (error) {
      // Product record is already deleted; do not fail the response for a
      // best-effort storage cleanup error. Log for reconciliation.
      console.error("Failed to delete unreferenced GridFS file after product deletion.", {
        productId: validProductId,
        storageId,
        error,
      });
    }
  }

  return { id: validProductId, deleted: true };
}
