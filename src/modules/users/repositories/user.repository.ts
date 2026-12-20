import { User } from "../models/user.model.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const userRepository = {
  async createUser(data: {
    name: string;
    email: string;
    password: string;
  }) {
    return User.create(data);
  },

  async findUserByEmail(email: string) {
    return User.findOne({ email }).select("+password");
  },

  async findUserById(userId: string) {
    return User.findById(userId);
  },

  async findUsersByIds(userIds: string[]) {
    if (userIds.length === 0) {
      return [];
    }

    return User.find({ _id: { $in: userIds } })
      .select("_id name email")
      .lean();
  },

  async searchSafeUsers(search: string, limit = 20) {
    const trimmed = search.trim();
    if (!trimmed) {
      return [];
    }

    const regex = new RegExp(escapeRegex(trimmed), "i");
    return User.find({ $or: [{ name: regex }, { email: regex }] })
      .select("_id name email")
      .limit(limit)
      .lean();
  },

  async findIdsByExactEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return [];
    const users = await User.find({ email: normalized }).select("_id").lean();
    return users.map((u) => String((u as { _id: unknown })._id));
  },

  async promoteBuyerToSeller(userId: string) {
    return User.findOneAndUpdate(
      { _id: userId, role: { $in: ["BUYER", "USER"] } },
      { $set: { role: "SELLER" } },
      { new: true }
    );
  },

  async findAdminPaginated(options: {
    page: number;
    limit: number;
    search?: string | undefined;
    role?: string | undefined;
    status?: string | undefined;
  }) {
    const filter: Record<string, unknown> = {};
    if (options.role) filter.role = options.role;
    if (options.status) filter.status = options.status;
    const search = options.search?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }
    const skip = (options.page - 1) * options.limit;
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).select("_id name email role status createdAt").lean(),
      User.countDocuments(filter),
    ]);
    return { users, total };
  },

  async updateStatusById(userId: string, status: "ACTIVE" | "BLOCKED") {
    return User.findByIdAndUpdate(userId, { $set: { status } }, { new: true }).select("_id name email role status createdAt");
  },
};
