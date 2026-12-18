import mongoose from "mongoose";
import { productRepository } from "../repositories/product.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { categoryRepository } from "../../categories/repositories/category.repository.js";
import { PUBLIC_PRODUCT_STATUS } from "../types/product-status.js";
import type { PublicProductListQuery } from "../validations/public-product.validation.js";

interface ProductRecord {
  _id: { toString(): string };
  name: string;
  categoryId: { toString(): string };
  shortDescription: string;
  fullDescription: string;
  thumbnailFileId?: { toString(): string };
  previewImageFileIds?: Array<{ toString(): string }>;
  digitalFileId?: { toString(): string };
  regularPrice: number;
  discountPrice?: number | null;
  tags?: string[];
  fileType: string;
  fileSize: number;
  sellerId: { toString(): string };
  status: string;
  rejectionReason?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

interface PublicSellerSummary {
  id: string;
  name: string;
}

interface PublicCategorySummary {
  id: string;
  name: string;
  slug: string;
}

export interface PublicProductListItemDto {
  id: string;
  name: string;
  shortDescription: string;
  regularPrice: number;
  discountPrice: number | null;
  effectivePrice: number;
  tags: string[];
  fileType: string;
  fileSize: number;
  thumbnailAvailable: boolean;
  previewImageCount: number;
  seller: PublicSellerSummary | null;
  category: PublicCategorySummary | null;
  averageRating: null;
  reviewCount: 0;
  salesCount: 0;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface PublicProductDetailDto {
  id: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  regularPrice: number;
  discountPrice: number | null;
  effectivePrice: number;
  tags: string[];
  fileType: string;
  fileSize: number;
  thumbnailAvailable: boolean;
  previewImageCount: number;
  seller: PublicSellerSummary | null;
  category: PublicCategorySummary | null;
  averageRating: null;
  reviewCount: 0;
  salesCount: 0;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface PaginatedPublicProductsDto {
  products: PublicProductListItemDto[];
  total: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getEffectivePrice(product: { regularPrice: number; discountPrice?: number | null }): number {
  return product.discountPrice ?? product.regularPrice;
}

function toPublicSellerSummary(user: { _id: { toString(): string }; name: string }): PublicSellerSummary {
  return { id: user._id.toString(), name: user.name };
}

function toPublicCategorySummary(category: {
  _id: { toString(): string };
  name: string;
  slug: string;
}): PublicCategorySummary {
  return { id: category._id.toString(), name: category.name, slug: category.slug };
}

async function getPublicMaps(products: ProductRecord[]) {
  const sellerIds = [...new Set(products.map((p) => p.sellerId.toString()))];
  const categoryIds = [...new Set(products.map((p) => p.categoryId.toString()))];

  const [sellers, categories] = await Promise.all([
    userRepository.findUsersByIds(sellerIds),
    categoryRepository.findByIds(categoryIds),
  ]);

  const sellerMap = new Map<string, PublicSellerSummary>();
  for (const seller of sellers) sellerMap.set(seller._id.toString(), toPublicSellerSummary(seller));

  const categoryMap = new Map<string, PublicCategorySummary>();
  for (const category of categories) {
    categoryMap.set(category._id.toString(), toPublicCategorySummary(category));
  }

  return { sellerMap, categoryMap };
}

function toPublicListItemDto(
  product: ProductRecord,
  sellerMap: Map<string, PublicSellerSummary>,
  categoryMap: Map<string, PublicCategorySummary>
): PublicProductListItemDto {
  return {
    id: product._id.toString(),
    name: product.name,
    shortDescription: product.shortDescription,
    regularPrice: product.regularPrice,
    discountPrice: product.discountPrice ?? null,
    effectivePrice: getEffectivePrice(product),
    tags: [...(product.tags ?? [])],
    fileType: product.fileType,
    fileSize: product.fileSize,
    thumbnailAvailable: Boolean(product.thumbnailFileId),
    previewImageCount: (product.previewImageFileIds ?? []).length,
    seller: sellerMap.get(product.sellerId.toString()) ?? null,
    category: categoryMap.get(product.categoryId.toString()) ?? null,
    averageRating: null,
    reviewCount: 0,
    salesCount: 0,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };
}

function toPublicDetailDto(
  product: ProductRecord,
  seller: PublicSellerSummary | null,
  category: PublicCategorySummary | null
): PublicProductDetailDto {
  return {
    id: product._id.toString(),
    name: product.name,
    shortDescription: product.shortDescription,
    fullDescription: product.fullDescription,
    regularPrice: product.regularPrice,
    discountPrice: product.discountPrice ?? null,
    effectivePrice: getEffectivePrice(product),
    tags: [...(product.tags ?? [])],
    fileType: product.fileType,
    fileSize: product.fileSize,
    thumbnailAvailable: Boolean(product.thumbnailFileId),
    previewImageCount: (product.previewImageFileIds ?? []).length,
    seller,
    category,
    averageRating: null,
    reviewCount: 0,
    salesCount: 0,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };
}

export async function listPublicProducts(
  query: PublicProductListQuery
): Promise<PaginatedPublicProductsDto> {
  if (query.minRating !== undefined && query.minRating > 0) {
    throw createHttpError(
      "Minimum rating filtering is unavailable because no Review schema is implemented in this codebase.",
      400
    );
  }

  if (query.sort === "best_selling") {
    throw createHttpError(
      "Best-selling sorting is unavailable because no Order/Payment schema is implemented in this codebase.",
      400
    );
  }

  const match: Record<string, unknown> = {
    status: PUBLIC_PRODUCT_STATUS,
  };

  if (query.category) {
    match.categoryId = new mongoose.Types.ObjectId(query.category);
  }

  if (query.fileType) {
    match.fileType = query.fileType.toLowerCase();
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    match.$or = [
      { name: regex },
      { shortDescription: regex },
      { fullDescription: regex },
      { tags: regex },
    ];
  }

  const andConditions: Record<string, unknown>[] = [];
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    andConditions.push({
      $expr: {
        $and: [
          query.minPrice !== undefined
            ? { $gte: [{ $ifNull: ["$discountPrice", "$regularPrice"] }, query.minPrice] }
            : { $eq: [1, 1] },
          query.maxPrice !== undefined
            ? { $lte: [{ $ifNull: ["$discountPrice", "$regularPrice"] }, query.maxPrice] }
            : { $eq: [1, 1] },
        ],
      },
    });
  }

  if (andConditions.length > 0) {
    match.$and = andConditions;
  }

  const sortStage: Record<string, 1 | -1> =
    query.sort === "price_asc"
      ? { effectivePrice: 1, createdAt: -1, _id: -1 }
      : query.sort === "price_desc"
        ? { effectivePrice: -1, createdAt: -1, _id: -1 }
        : { createdAt: -1, _id: -1 };

  const skip = (query.page - 1) * query.limit;

  const pipeline: mongoose.PipelineStage[] = [
    { $match: match },
    {
      $addFields: {
        effectivePrice: { $ifNull: ["$discountPrice", "$regularPrice"] },
      },
    },
    { $sort: sortStage },
    {
      $facet: {
        products: [{ $skip: skip }, { $limit: query.limit }],
        totalCount: [{ $count: "count" }],
      },
    },
  ];

  const [result] = await productRepository.aggregatePublicProducts(pipeline);
  const facet = (result ?? { products: [], totalCount: [] }) as {
    products: ProductRecord[];
    totalCount: Array<{ count: number }>;
  };

  const products = facet.products ?? [];
  const total = facet.totalCount[0]?.count ?? 0;
  const { sellerMap, categoryMap } = await getPublicMaps(products);
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    products: products.map((product) => toPublicListItemDto(product, sellerMap, categoryMap)),
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}

export async function getPublicProductById(
  productId: string
): Promise<PublicProductDetailDto> {
  if (!mongoose.isValidObjectId(productId)) {
    throw createHttpError("Invalid product ID.", 400);
  }

  const product = await productRepository.findPublicById(productId);
  if (!product) {
    throw createHttpError("Product not found.", 404);
  }

  const record = product as unknown as ProductRecord;
  const [seller] = await userRepository.findUsersByIds([record.sellerId.toString()]);
  const category = await categoryRepository.findById(record.categoryId.toString());

  return toPublicDetailDto(
    record,
    seller ? toPublicSellerSummary(seller) : null,
    category ? toPublicCategorySummary(category) : null
  );
}
