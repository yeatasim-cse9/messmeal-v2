import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  MONTH_KEY_REGEX,
  MONTH_STATUSES,
  type MonthStatus,
} from "@/types/domain";
import { signedPaisa } from "./shared";

export interface IOpeningBalance {
  memberId: Types.ObjectId;
  amountPaisa: number;
}

export interface IMonth {
  messId: Types.ObjectId;
  monthKey: string;
  status: MonthStatus;
  /** Monthly active-member snapshot. */
  memberIds: Types.ObjectId[];
  openingBalances: IOpeningBalance[];
  carryForwardSourceMonthKey?: string | null;
  settledTransferKeys: string[];
  closedAt?: Date | null;
  closedBy?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const openingBalanceSchema = new Schema<IOpeningBalance>(
  {
    memberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      required: true,
    },
    amountPaisa: signedPaisa,
  },
  { _id: false },
);

const monthSchema = new Schema<IMonth>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthKey: {
      type: String,
      required: true,
      match: [MONTH_KEY_REGEX, "monthKey must be YYYY-MM"],
    },
    status: { type: String, enum: MONTH_STATUSES, default: "open" },
    memberIds: [
      { type: Schema.Types.ObjectId, ref: "MessMembership" },
    ],
    openingBalances: { type: [openingBalanceSchema], default: [] },
    carryForwardSourceMonthKey: {
      type: String,
      default: null,
      validate: {
        validator: (v: string | null | undefined) =>
          v == null || MONTH_KEY_REGEX.test(v),
        message: "carryForwardSourceMonthKey must be YYYY-MM",
      },
    },
    settledTransferKeys: { type: [String], default: [] },
    closedAt: { type: Date, default: null },
    closedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    version: { type: Number, default: 1 },
  },
  { timestamps: true },
);

monthSchema.index({ messId: 1, monthKey: 1 }, { unique: true });

export const Month: Model<IMonth> =
  (models.Month as Model<IMonth> | undefined) ??
  model<IMonth>("Month", monthSchema);
