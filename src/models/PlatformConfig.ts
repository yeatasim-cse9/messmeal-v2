import { Schema, model, models, type Model } from "mongoose";

/**
 * Singleton platform-wide settings (free-plan limit, Pro pricing and the
 * manual bKash/Nagad payment numbers) editable by the super admin.
 * Exactly one document exists, keyed by `key: "default"`; when it is
 * absent, `getPlatformConfig()` falls back to the code defaults in
 * `src/lib/plans.ts` plus the NEXT_PUBLIC_PAYMENT_* env numbers.
 */
export interface IPlatformConfig {
  key: string;
  freeMaxActiveMembers: number;
  proMonthlyAmountPaisa: number;
  proMonthlyDays: number;
  proYearlyAmountPaisa: number;
  proYearlyDays: number;
  bkashNumber: string;
  nagadNumber: string;
  paymentNoteBn: string;
  updatedByEmail: string;
  createdAt: Date;
  updatedAt: Date;
}

const integer = (message: string) => ({
  validator: (v: number) => Number.isInteger(v),
  message,
});

const platformConfigSchema = new Schema<IPlatformConfig>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      enum: ["default"],
      default: "default",
    },
    freeMaxActiveMembers: {
      type: Number,
      required: true,
      default: 5,
      min: 1,
      max: 100,
      validate: integer("freeMaxActiveMembers must be an integer"),
    },
    proMonthlyAmountPaisa: {
      type: Number,
      required: true,
      default: 9900,
      min: 100,
      validate: integer("proMonthlyAmountPaisa must be an integer (paisa)"),
    },
    proMonthlyDays: {
      type: Number,
      required: true,
      default: 30,
      min: 1,
      max: 366,
      validate: integer("proMonthlyDays must be an integer"),
    },
    proYearlyAmountPaisa: {
      type: Number,
      required: true,
      default: 99900,
      min: 100,
      validate: integer("proYearlyAmountPaisa must be an integer (paisa)"),
    },
    proYearlyDays: {
      type: Number,
      required: true,
      default: 365,
      min: 1,
      max: 3650,
      validate: integer("proYearlyDays must be an integer"),
    },
    bkashNumber: { type: String, default: "", trim: true, maxlength: 20 },
    nagadNumber: { type: String, default: "", trim: true, maxlength: 20 },
    paymentNoteBn: { type: String, default: "", trim: true, maxlength: 500 },
    updatedByEmail: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },
  },
  { timestamps: true },
);

export const PlatformConfig: Model<IPlatformConfig> =
  (models.PlatformConfig as Model<IPlatformConfig> | undefined) ??
  model<IPlatformConfig>("PlatformConfig", platformConfigSchema);
