import { Schema, model, models, type Model } from "mongoose";

export interface IUser {
  firebaseUid: string;
  name?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    firebaseUid: { type: String, required: true, unique: true, trim: true },
    name: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    avatar: { type: String, trim: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const User: Model<IUser> =
  (models.User as Model<IUser> | undefined) ?? model<IUser>("User", userSchema);
