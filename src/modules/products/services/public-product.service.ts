import mongoose from "mongoose";
import { productRepository } from "../repositories/product.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { categoryRepository } from "../../categories/repositories/category.repository.js";
import { sellerVerificationRepository } from "../../seller-verifications/repositories/seller-verification.repository.js";
import { PUBLIC_PRODUCT_STATUS } from "../types/product-status.js";
import { resolvePublicProductFileTypes } from "../validations/public-product.validation.js";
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
  averageRating?: number | null;
  reviewCount?: number;
  salesCount?: number;
}

interface PublicSellerSummary { id: string; name: string; isVerified: boolean; }
interface PublicCategorySummary { id: string; name: string; slug: string; }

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
  averageRating: number | null;
  reviewCount: number;
  salesCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface PublicProductDetailDto extends PublicProductListItemDto {
  fullDescription: string;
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
function toPublicSellerSummary(user: { _id: { toString(): string }; name: string }, isVerified: boolean): PublicSellerSummary {
  return { id: user._id.toString(), name: user.name, isVerified };
}
function toPublicCategorySummary(category: { _id: { toString(): string }; name: string; slug: string }): PublicCategorySummary {
  return { id: category._id.toString(), name: category.name, slug: category.slug };
}

async function getPublicMaps(products: ProductRecord[]) {
  const sellerIds = [...new Set(products.map((p) => p.sellerId.toString()))];
  const categoryIds = [...new Set(products.map((p) => p.categoryId.toString()))];
  const [sellers, categories, approvedSellerIds] = await Promise.all([
    userRepository.findUsersByIds(sellerIds),
    categoryRepository.findByIds(categoryIds),
    sellerVerificationRepository.findApprovedSellerIds(sellerIds),
  ]);
  const approvedSet = new Set(approvedSellerIds.map((id) => id.toString()));
  const sellerMap = new Map<string, PublicSellerSummary>();
  for (const seller of sellers) {
    const id = seller._id.toString();
    sellerMap.set(id, toPublicSellerSummary(seller, approvedSet.has(id)));
  }
  const categoryMap = new Map<string, PublicCategorySummary>();
  for (const category of categories) categoryMap.set(category._id.toString(), toPublicCategorySummary(category));
  return { sellerMap, categoryMap };
}

function toPublicListItemDto(product: ProductRecord, sellerMap: Map<string, PublicSellerSummary>, categoryMap: Map<string, PublicCategorySummary>): PublicProductListItemDto {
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
    averageRating: typeof product.averageRating === "number" ? Number(product.averageRating.toFixed(2)) : null,
    reviewCount: typeof product.reviewCount === "number" ? product.reviewCount : 0,
    salesCount: typeof product.salesCount === "number" ? product.salesCount : 0,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
  };
}

function toPublicDetailDto(product: ProductRecord, seller: PublicSellerSummary | null, category: PublicCategorySummary | null): PublicProductDetailDto {
  return {
    ...toPublicListItemDto(product, new Map(seller ? [[seller.id, seller]] : []), new Map(category ? [[category.id, category]] : [])),
    fullDescription: product.fullDescription,
    seller,
    category,
  };
}

function buildPublicAggregationPipeline(query: PublicProductListQuery, options: { paginate: boolean; productId?: string; sellerIds?: string[] }) {
  const match: Record<string, unknown> = { status: PUBLIC_PRODUCT_STATUS };
  if (options.productId) match._id = new mongoose.Types.ObjectId(options.productId);
  if (query.category) match.categoryId = new mongoose.Types.ObjectId(query.category);
  if (query.fileType) {
    const mimes = resolvePublicProductFileTypes(query.fileType);
    match.fileType = mimes && mimes.length > 1 ? { $in: mimes } : (mimes?.[0] ?? query.fileType.toLowerCase());
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    const orConditions: Record<string, unknown>[] = [
      { name: regex },
      { shortDescription: regex },
      { fullDescription: regex },
      { tags: regex },
    ];
    if (options.sellerIds && options.sellerIds.length > 0) {
      orConditions.push({ sellerId: { $in: options.sellerIds.filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id)) } });
    }
    match.$or = orConditions;
  }
  const andConditions: Record<string, unknown>[] = [];
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    andConditions.push({
      $expr: {
        $and: [
          query.minPrice !== undefined ? { $gte: [{ $ifNull: ["$discountPrice", "$regularPrice"] }, query.minPrice] } : { $eq: [1, 1] },
          query.maxPrice !== undefined ? { $lte: [{ $ifNull: ["$discountPrice", "$regularPrice"] }, query.maxPrice] } : { $eq: [1, 1] },
        ],
      },
    });
  }
  if (andConditions.length > 0) match.$and = andConditions;

  const sortStage: Record<string, 1 | -1> =
    query.sort === "price_asc" ? { effectivePrice: 1, createdAt: -1, _id: -1 }
    : query.sort === "price_desc" ? { effectivePrice: -1, createdAt: -1, _id: -1 }
    : query.sort === "best_selling" ? { salesCount: -1, createdAt: -1, _id: -1 }
    : { createdAt: -1, _id: -1 };

  const pipeline: mongoose.PipelineStage[] = [
    { $match: match },
    { $addFields: { effectivePrice: { $ifNull: ["$discountPrice", "$regularPrice"] } } },
    {
      $lookup: {
        from: "reviews",
        let: { pid: "$_id" },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ["$productId", "$$pid"] }, { $eq: ["$visibilityStatus", "VISIBLE"] }] } } },
          { $group: { _id: "$productId", averageRating: { $avg: "$rating" }, reviewCount: { $sum: 1 } } },
        ],
        as: "reviewStats",
      },
    },
    {
      $lookup: {
        from: "orders",
        let: { pid: "$_id" },
        pipeline: [
          { $match: { paymentStatus: "PAID" } },
          { $unwind: "$items" },
          { $match: { $expr: { $eq: ["$items.productId", "$$pid"] } } },
          { $group: { _id: "$items.productId", salesCount: { $sum: "$items.quantity" } } },
        ],
        as: "salesStats",
      },
    },
    {
      $addFields: {
        reviewCount: { $ifNull: [{ $arrayElemAt: ["$reviewStats.reviewCount", 0] }, 0] },
        averageRating: { $ifNull: [{ $arrayElemAt: ["$reviewStats.averageRating", 0] }, null] },
        salesCount: { $ifNull: [{ $arrayElemAt: ["$salesStats.salesCount", 0] }, 0] },
      },
    },
    { $project: { reviewStats: 0, salesStats: 0 } },
  ];

  if (query.minRating !== undefined && query.minRating > 0) {
    pipeline.push({ $match: { averageRating: { $ne: null, $gte: query.minRating } } });
  }

  pipeline.push({ $sort: sortStage });

  if (options.paginate) {
    const skip = (query.page - 1) * query.limit;
    pipeline.push({
      $facet: {
        products: [{ $skip: skip }, { $limit: query.limit }],
        totalCount: [{ $count: "count" }],
      },
    });
  }
  return pipeline;
}

export async function listPublicProducts(query: PublicProductListQuery): Promise<PaginatedPublicProductsDto> {
  let sellerIds: string[] | undefined;
  if (query.search) {
    const matchedSellers = await userRepository.searchSafeUsers(query.search, 50);
    sellerIds = matchedSellers.map((seller) => seller._id.toString());
  }

  const pipeline = buildPublicAggregationPipeline(query, { paginate: true, ...(sellerIds ? { sellerIds } : {}) });
  const [result] = await productRepository.aggregatePublicProducts(pipeline);
  const facet = (result ?? { products: [], totalCount: [] }) as { products: ProductRecord[]; totalCount: Array<{ count: number }> };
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

export async function getPublicProductById(productId: string): Promise<PublicProductDetailDto> {
  if (!mongoose.isValidObjectId(productId)) {
    throw createHttpError("Invalid product ID.", 400);
  }
  // Use aggregation so detail also includes real rating/sales.
  const pipeline = buildPublicAggregationPipeline({
    page: 1, limit: 1, sort: "newest",
  } as PublicProductListQuery, { paginate: false, productId });
  const rows = await productRepository.aggregatePublicProducts(pipeline) as unknown as ProductRecord[];
  const product = rows[0];
  if (!product) {
    throw createHttpError("Product not found.", 404);
  }
  const sellerId = product.sellerId.toString();
  const [[seller], category, approvedSellerIds] = await Promise.all([
    userRepository.findUsersByIds([sellerId]),
    categoryRepository.findById(product.categoryId.toString()),
    sellerVerificationRepository.findApprovedSellerIds([sellerId]),
  ]);
  const isVerified = approvedSellerIds.some((id) => id.toString() === sellerId);
  return toPublicDetailDto(product, seller ? toPublicSellerSummary(seller, isVerified) : null, category ? toPublicCategorySummary(category) : null);
}
