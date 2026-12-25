import mongoose from "mongoose";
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
    return users.map((u) => String(u._id));
  },

  async findAdminIds(excludeUserIds: string[] = []) {
    const validExcluded = [...new Set(excludeUserIds)].filter((id) =>
      mongoose.isValidObjectId(id)
    );
    const filter: Record<string, unknown> = {
      role: "ADMIN",
      status: "ACTIVE",
    };
    if (validExcluded.length > 0) {
      filter._id = { $nin: validExcluded };
    }
    const admins = await User.find(filter).select("_id").lean();
    return admins.map((admin) => String(admin._id));
  },

  async updateStatusById(userId: string, status: "ACTIVE" | "BLOCKED") {
    return User.findByIdAndUpdate(
      userId,
      { $set: { status } },
      { returnDocument: "after" }
    );
  },

  async updateRoleById(userId: string, role: "BUYER" | "SELLER" | "ADMIN") {
    return User.findByIdAndUpdate(
      userId,
      { $set: { role } },
      { returnDocument: "after" }
    );
  },

  async updateProfileById(userId: string, data: { name: string }) {
    return User.findByIdAndUpdate(
      userId,
      { $set: { name: data.name } },
      { returnDocument: "after" }
    );
  },

  async updateImageById(userId: string, image: string | null) {
    return User.findByIdAndUpdate(
      userId,
      { $set: { image } },
      { returnDocument: "after" }
    );
  },

  async promoteBuyerToSeller(userId: string) {
    return User.findOneAndUpdate(
      { _id: userId, role: { $in: ["BUYER", "USER"] } },
      { $set: { role: "SELLER" } },
      { returnDocument: "after" }
    );
  },

  async listAdminUsers(filters: {
    search?: string;
    role?: "BUYER" | "SELLER" | "ADMIN";
    status?: "ACTIVE" | "BLOCKED";
    page: number;
    limit: number;
  }) {
    const query: Record<string, unknown> = {};

    if (filters.search?.trim()) {
      const regex = new RegExp(escapeRegex(filters.search.trim()), "i");
      query.$or = [{ name: regex }, { email: regex }];
    }
    if (filters.role) query.role = filters.role;
    if (filters.status) query.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [users, total] = await Promise.all([
      User.find(query)
        .select("_id name email role status createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(filters.limit)
        .lean(),
      User.countDocuments(query),
    ]);

    return { users, total };
  },
};
