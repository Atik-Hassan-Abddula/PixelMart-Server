import { Category } from "../models/category.model.js";

export const categoryRepository = {
  async create(data: { name: string; slug: string; isActive: boolean }) {
    return Category.create(data);
  },

  async findById(categoryId: string) {
    return Category.findById(categoryId);
  },

  async findByIds(categoryIds: string[]) {
    if (categoryIds.length === 0) {
      return [];
    }

    return Category.find({ _id: { $in: categoryIds } })
      .select("_id name slug isActive")
      .lean();
  },

  async findBySlug(slug: string) {
    return Category.findOne({ slug });
  },

  async findAll() {
    return Category.find().sort({ createdAt: -1, _id: -1 }).lean();
  },

  async findAllActive() {
    return Category.find({ isActive: true }).sort({ name: 1, _id: 1 }).lean();
  },

  async updateById(
    categoryId: string,
    data: Partial<{ name: string; slug: string; isActive: boolean }>
  ) {
    return Category.findByIdAndUpdate(
      categoryId,
      { $set: data },
      { new: true, runValidators: true }
    );
  },
};
