import { User } from "../models/user.model.js";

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

  async promoteBuyerToSeller(userId: string) {
    return User.findOneAndUpdate(
      { _id: userId, role: { $in: ["BUYER", "USER"] } },
      { $set: { role: "SELLER" } },
      { new: true }
    );
  },
};
