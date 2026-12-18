import { Category } from "../../categories/models/category.model.js";
import { Product } from "../../products/models/product.model.js";
import { Review } from "../../reviews/models/review.model.js";

export async function listPublicActiveCategories() {
  const categories = await Category.find({ isActive: true })
    .select("_id name slug")
    .sort({ name: 1, _id: 1 })
    .lean();

  return categories.map((c: any) => ({
    id: String(c._id),
    name: c.name,
    slug: c.slug,
  }));
}

export async function listFeaturedCreators(limit: number) {
  // Eligible sellers: ACTIVE SELLER users with at least one APPROVED product.
  // Aggregation uses real DB data; no private fields exposed.
  const creators = await Product.aggregate([
    { $match: { status: "APPROVED" } },
    { $group: { _id: "$sellerId", publishedProductCount: { $sum: 1 } } },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "seller" } },
    { $unwind: "$seller" },
    { $match: { "seller.role": "SELLER", "seller.status": "ACTIVE" } },
    { $sort: { publishedProductCount: -1, "seller.createdAt": -1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        id: "$seller._id",
        name: "$seller.name",
        profileImage: { $literal: null }, // No profile image field exists in schema; null avoids fake data.
        publishedProductCount: 1,
      },
    },
  ]);

  return creators.map((c: any) => ({
    id: String(c.id),
    name: c.name,
    profileImage: c.profileImage ?? null,
    publishedProductCount: c.publishedProductCount ?? 0,
  }));
}

export async function listHomepageReviews(query: { page: number; limit: number }) {
  const skip = (query.page - 1) * query.limit;

  const pipeline: any[] = [
    { $match: { visibilityStatus: "VISIBLE" } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product" } },
    { $unwind: "$product" },
    { $match: { "product.status": "APPROVED" } },
    { $lookup: { from: "users", localField: "buyerId", foreignField: "_id", as: "buyer" } },
    { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
    {
      $facet: {
        reviews: [
          { $skip: skip },
          { $limit: query.limit },
          {
            $project: {
              _id: 1,
              rating: 1,
              comment: 1,
              createdAt: 1,
              product: {
                id: "$product._id",
                name: "$product.name",
                thumbnailFileId: "$product.thumbnailFileId",
              },
              reviewer: {
                id: "$buyer._id",
                name: "$buyer.name",
              },
            },
          },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  ];

  const [result] = await Review.aggregate(pipeline);
  const facet = result ?? { reviews: [], totalCount: [] };
  const total = facet.totalCount?.[0]?.count ?? 0;
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  const reviews = (facet.reviews ?? []).map((r: any) => ({
    id: String(r._id),
    rating: r.rating,
    comment: r.comment ?? null,
    createdAt: r.createdAt ?? null,
    reviewer: {
      id: r.reviewer?.id ? String(r.reviewer.id) : null,
      displayName: r.reviewer?.name ?? "Buyer",
      profileImage: null, // No public profile image field in schema; null avoids fake data.
    },
    product: {
      id: r.product?.id ? String(r.product.id) : null,
      name: r.product?.name ?? null,
      thumbnailAvailable: Boolean(r.product?.thumbnailFileId),
    },
  }));

  return {
    reviews,
    total,
    currentPage: query.page,
    totalPages,
    pageSize: query.limit,
  };
}
