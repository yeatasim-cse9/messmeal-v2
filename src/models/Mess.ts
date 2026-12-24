import { Schema, model, models, type Model, type Types } from "mongoose";
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/types/domain";

export interface IMess {
  name: string;
  inviteCode: string;
  currency: string;
  plan: SubscriptionPlan;
  planExpiresAt?: Date | null;
  mealCutoffHour: number;
  /** Soft-archive (Task 23): set when the manager archives the mess.
   *  Archived messes disappear from lists/access/join; data is kept. */
  archivedAt?: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const messSchema = new Schema<IMess>(
  {
    name: { type: String, required: true, trim: true },
    inviteCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    currency: { type: String, default: "BDT", trim: true },
    plan: { type: String, enum: SUBSCRIPTION_PLANS, default: "free" },
    planExpiresAt: { type: Date, default: null },
    mealCutoffHour: { type: Number, min: 0, max: 23, default: 22 },
    archivedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const Mess: Model<IMess> =
  (models.Mess as Model<IMess> | undefined) ?? model<IMess>("Mess", messSchema);
