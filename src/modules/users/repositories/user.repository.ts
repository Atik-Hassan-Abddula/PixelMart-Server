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
};
