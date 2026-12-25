import mongoose from "mongoose";
import { productRepository } from "../repositories/product.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { categoryRepository } from "../../categories/repositories/category.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyProductApproved,
  notifyProductArchived,
  notifyProductRejected,
} from "../../notifications/services/notification.events.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import {
  isProductStatus,
  type ProductStatus,
} from "../types/product-status.js";
import type { AdminProductListQuery, RejectProductInput } from "../validations/admin-product.validation.js";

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

interface SellerSummary {
  id: string;
  name: string;
  email: string;
}

interface CategorySummary {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

export interface AdminProductListItemDto {
  id: string;
  name: string;
  shortDescription: string;
  regularPrice: number;
  discountPrice: number | null;
  status: ProductStatus;
  rejectionReason: string | null;
  thumbnailFileId: string;
  fileType: string;
  fileSize: number;
  seller: SellerSummary | null;
  category: CategorySummary | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AdminProductDetailDto {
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
  seller: SellerSummary | null;
  category: CategorySummary | null;
  status: ProductStatus;
  rejectionReason: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface PaginatedAdminProductsDto {
  products: AdminProductListItemDto[];
  total: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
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

function toSellerSummary(user: {
  _id: { toString(): string };
  name: string;
  email: string;
}): SellerSummary {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
  };
}

function toCategorySummary(category: {
  _id: { toString(): string };
  name: string;
  slug: string;
  isActive: boolean;
}): CategorySummary {
  return {
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
    isActive: category.isActive,
  };
}

async function getSellerAndCategoryMaps(products: ProductRecord[]) {
  const sellerIds = [...new Set(products.map((p) => p.sellerId.toString()))];
  const categoryIds = [...new Set(products.map((p) => p.categoryId.toString()))];

  const [sellers, categories] = await Promise.all([
    userRepository.findUsersByIds(sellerIds),
    categoryRepository.findByIds(categoryIds),
  ]);

  const sellerMap = new Map<string, SellerSummary>();
  for (const seller of sellers) {
    sellerMap.set(seller._id.toString(), toSellerSummary(seller));
  }

  const categoryMap = new Map<string, CategorySummary>();
  for (const category of categories) {
    categoryMap.set(category._id.toString(), toCategorySummary(category));
  }

  return { sellerMap, categoryMap };
}

function toAdminListItemDto(
  product: ProductRecord,
  sellerMap: Map<string, SellerSummary>,
  categoryMap: Map<string, CategorySummary>
): AdminProductListItemDto {
  const sellerId = product.sellerId.toString();
  const categoryId = product.categoryId.toString();

  return {
    id: product._id.toString(),
    name: product.name,
    shortDescription: product.shortDescription,
    regularPrice: product.regularPrice,
    discountPrice: product.discountPrice ?? null,
    status: product.status,
    rejectionReason: product.rejectionReason ?? null,
    thumbnailFileId: product.thumbnailFileId.toString(),
    fileType: product.fileType,
    fileSize: product.fileSize,
    seller: sellerMap.get(sellerId) ?? null,
    category: categoryMap.get(categoryId) ?? null,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };
}

function toAdminDetailDto(
  product: ProductRecord,
  seller: SellerSummary | null,
  category: CategorySummary | null
): AdminProductDetailDto {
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
    seller,
    category,
    status: product.status,
    rejectionReason: product.rejectionReason ?? null,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };
}

export async function listAdminProducts(
  query: AdminProductListQuery
): Promise<PaginatedAdminProductsDto> {
  const page = query.page;
  const limit = query.limit;

  let sellerIds: string[] | undefined;
  if (query.search) {
    const matchedSellers = await userRepository.searchSafeUsers(query.search, 50);
    sellerIds = matchedSellers.map((seller) => seller._id.toString());
  }

  const { products, total } = await productRepository.findAdminPaginated({
    page,
    limit,
    ...(query.status ? { status: query.status } : {}),
    ...(query.search ? { search: query.search } : {}),
    ...(sellerIds ? { sellerIds } : {}),
  });

  const { sellerMap, categoryMap } = await getSellerAndCategoryMaps(
    products as unknown as ProductRecord[]
  );

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    products: (products as unknown as ProductRecord[]).map((product) =>
      toAdminListItemDto(product, sellerMap, categoryMap)
    ),
    total,
    currentPage: page,
    totalPages,
    pageSize: limit,
  };
}

export async function getAdminProductById(
  productId: string
): Promise<AdminProductDetailDto> {
  const validProductId = getValidProductId(productId);
  const product = await productRepository.findById(validProductId);

  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  const record = product as unknown as ProductRecord;
  const [seller] = await userRepository.findUsersByIds([record.sellerId.toString()]);
  const category = await categoryRepository.findById(record.categoryId.toString());

  return toAdminDetailDto(
    record,
    seller ? toSellerSummary(seller) : null,
    category ? toCategorySummary(category) : null
  );
}

async function getProductForModeration(productId: string) {
  const validProductId = getValidProductId(productId);
  const product = await productRepository.findById(validProductId);

  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  if (!isProductStatus(product.status)) {
    throw createHttpError("Product status is invalid.", 500);
  }

  return product;
}

export async function approveAdminProduct(
  productId: string,
  options: { actorUserId: string; requestId?: string | null }
): Promise<AdminProductDetailDto> {
  const product = await getProductForModeration(productId);

  if (product.status === "APPROVED") {
    throw createHttpError("Product is already approved.", 409);
  }

  if (product.status === "ARCHIVED") {
    throw createHttpError(
      "Archived products must be restored before approval.",
      409
    );
  }

  if (product.status !== "PENDING" && product.status !== "REJECTED") {
    throw createHttpError("Only pending or rejected products can be approved.", 409);
  }

  const beforeStatus = product.status;
  product.status = "APPROVED";
  product.rejectionReason = null as never;
  await product.validate();
  const saved = (await product.save()) as unknown as ProductRecord;

  await recordAdminAudit({
    actorUserId: options.actorUserId,
    action: "PRODUCT_APPROVED",
    targetType: "PRODUCT",
    targetId: saved._id.toString(),
    summary: {
      before: { status: beforeStatus },
      after: { status: "APPROVED" },
    },
    requestId: options.requestId ?? null,
  });

  await safeNotify("admin product approved notifications", () =>
    notifyProductApproved({
      productId: saved._id.toString(),
      productName: saved.name,
      sellerId: saved.sellerId.toString(),
      actorAdminId: options.actorUserId,
      updatedAt: (saved.updatedAt ?? new Date()) as Date,
    })
  );

  const [seller] = await userRepository.findUsersByIds([saved.sellerId.toString()]);
  const category = await categoryRepository.findById(saved.categoryId.toString());

  return toAdminDetailDto(
    saved,
    seller ? toSellerSummary(seller) : null,
    category ? toCategorySummary(category) : null
  );
}

export async function rejectAdminProduct(
  productId: string,
  input: RejectProductInput,
  options: { actorUserId: string; requestId?: string | null }
): Promise<AdminProductDetailDto> {
  const product = await getProductForModeration(productId);

  if (product.status === "ARCHIVED") {
    throw createHttpError("Archived products cannot be rejected.", 409);
  }

  if (
    product.status !== "PENDING" &&
    product.status !== "APPROVED" &&
    product.status !== "REJECTED"
  ) {
    throw createHttpError("Product cannot be rejected in its current state.", 409);
  }

  const reason = input.rejectionReason.trim();
  if (!reason) {
    throw createHttpError("Rejection reason is required.", 400);
  }

  const beforeStatus = product.status;
  product.status = "REJECTED";
  product.rejectionReason = reason as never;
  await product.validate();
  const saved = (await product.save()) as unknown as ProductRecord;

  await recordAdminAudit({
    actorUserId: options.actorUserId,
    action: "PRODUCT_REJECTED",
    targetType: "PRODUCT",
    targetId: saved._id.toString(),
    summary: {
      before: { status: beforeStatus },
      after: { status: "REJECTED" },
    },
    reason,
    requestId: options.requestId ?? null,
  });

  await safeNotify("admin product rejected notifications", () =>
    notifyProductRejected({
      productId: saved._id.toString(),
      productName: saved.name,
      sellerId: saved.sellerId.toString(),
      actorAdminId: options.actorUserId,
      reason,
      updatedAt: (saved.updatedAt ?? new Date()) as Date,
    })
  );

  const [seller] = await userRepository.findUsersByIds([saved.sellerId.toString()]);
  const category = await categoryRepository.findById(saved.categoryId.toString());

  return toAdminDetailDto(
    saved,
    seller ? toSellerSummary(seller) : null,
    category ? toCategorySummary(category) : null
  );
}

export async function archiveAdminProduct(
  productId: string,
  options: { actorUserId: string; requestId?: string | null }
): Promise<AdminProductDetailDto> {
  const product = await getProductForModeration(productId);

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

  const beforeStatus = product.status;
  product.status = "ARCHIVED";
  product.rejectionReason = null as never;
  await product.validate();
  const saved = (await product.save()) as unknown as ProductRecord;

  await recordAdminAudit({
    actorUserId: options.actorUserId,
    action: "PRODUCT_ARCHIVED",
    targetType: "PRODUCT",
    targetId: saved._id.toString(),
    summary: {
      before: { status: beforeStatus },
      after: { status: "ARCHIVED" },
    },
    requestId: options.requestId ?? null,
  });

  await safeNotify("admin product archived notifications", async () => {
    const affectedBuyerIds = await orderRepository.findDistinctBuyerIdsByPaidProduct(
      saved._id.toString()
    );
    await notifyProductArchived({
      productId: saved._id.toString(),
      productName: saved.name,
      sellerId: saved.sellerId.toString(),
      actorUserId: options.actorUserId,
      actorRole: "ADMIN",
      updatedAt: (saved.updatedAt ?? new Date()) as Date,
      affectedBuyerIds,
    });
  });

  const [seller] = await userRepository.findUsersByIds([saved.sellerId.toString()]);
  const category = await categoryRepository.findById(saved.categoryId.toString());

  return toAdminDetailDto(
    saved,
    seller ? toSellerSummary(seller) : null,
    category ? toCategorySummary(category) : null
  );
}
