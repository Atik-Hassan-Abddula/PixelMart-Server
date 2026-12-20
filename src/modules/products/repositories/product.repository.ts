import { Product } from "../models/product.model.js";
import type { ProductStatus } from "../types/product-status.js";

export interface AdminProductListFilter {
  status?: ProductStatus;
  search?: string;
  sellerIds?: string[];
}

export interface ProductCreateData {
  name: string;
  categoryId: string;
  shortDescription: string;
  fullDescription: string;
  thumbnailFileId: string;
  previewImageFileIds: string[];
  digitalFileId: string;
  regularPrice: number;
  discountPrice?: number | null;
  tags: string[];
  fileType: string;
  fileSize: number;
  sellerId: string;
  status: ProductStatus;
  rejectionReason: null;
}

export type ProductUpdateData = Partial<{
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
  status: ProductStatus;
  rejectionReason: string | null;
}>;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const productRepository = {
  async create(data: ProductCreateData) {
    return Product.create(data);
  },

  async findById(productId: string) {
    return Product.findById(productId);
  },

  async findByIds(productIds: string[]) {
    if (productIds.length === 0) return [];
    return Product.find({ _id: { $in: productIds } }).select("_id name").lean();
  },

  async findByIdForSeller(productId: string, sellerId: string) {
    return Product.findOne({ _id: productId, sellerId });
  },

  async findAllBySeller(sellerId: string) {
    return Product.find({ sellerId }).sort({ createdAt: -1, _id: -1 }).lean();
  },

  async findAdminPaginated(options: {
    page: number;
    limit: number;
    status?: ProductStatus;
    search?: string;
    sellerIds?: string[];
  }) {
    const filter: Record<string, unknown> = {};

    if (options.status) {
      filter.status = options.status;
    }

    const search = options.search?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const orConditions: Record<string, unknown>[] = [{ name: regex }];

      if (options.sellerIds && options.sellerIds.length > 0) {
        orConditions.push({ sellerId: { $in: options.sellerIds } });
      }

      filter.$or = orConditions;
    }

    const skip = (options.page - 1) * options.limit;

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(options.limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    return { products, total };
  },

  async findPublicById(productId: string) {
    return Product.findOne({ _id: productId, status: "APPROVED" }).lean();
  },

  async findApprovedByIds(productIds: string[]) {
    if (productIds.length === 0) {
      return [];
    }

    return Product.find({
      _id: { $in: productIds },
      status: "APPROVED",
    }).lean();
  },

  async aggregatePublicProducts(pipeline: unknown[]) {
    return Product.aggregate(pipeline as never[]);
  },

  async save(product: {
    save: () => Promise<unknown>;
    validate: () => Promise<void>;
  }) {
    return product.save();
  },

  async deleteByIdForSeller(productId: string, sellerId: string) {
    return Product.findOneAndDelete({ _id: productId, sellerId });
  },

  async findReferencesToStorageIds(
    storageIds: string[],
    excludeProductId?: string
  ) {
    if (storageIds.length === 0) {
      return [];
    }

    const filter: Record<string, unknown> = {
      $or: [
        { thumbnailFileId: { $in: storageIds } },
        { previewImageFileIds: { $in: storageIds } },
        { digitalFileId: { $in: storageIds } },
      ],
    };

    if (excludeProductId) {
      filter._id = { $ne: excludeProductId };
    }

    return Product.find(filter)
      .select("_id thumbnailFileId previewImageFileIds digitalFileId sellerId")
      .lean();
  },
};
