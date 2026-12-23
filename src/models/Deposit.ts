import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  DEPOSIT_METHODS,
  DEPOSIT_STATUSES,
  ISO_DATE_REGEX,
  type DepositMethod,
  type DepositStatus,
} from "@/types/domain";
import { positivePaisa } from "./shared";

export interface IDeposit {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  memberId: Types.ObjectId;
  date: string;
  amountPaisa: number;
  method: DepositMethod;
  trxId?: string;
  status: DepositStatus;
  verifiedBy: Types.ObjectId | null;
  isDeleted: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const depositSchema = new Schema<IDeposit>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", required: true },
    memberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      required: true,
    },
    date: {
      type: String,
      required: true,
      match: [ISO_DATE_REGEX, "date must be YYYY-MM-DD"],
    },
    amountPaisa: positivePaisa,
    method: { type: String, enum: DEPOSIT_METHODS, required: true },
    trxId: { type: String, trim: true },
    status: { type: String, enum: DEPOSIT_STATUSES, default: "verified" },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

depositSchema.index({ messId: 1, monthId: 1, memberId: 1, isDeleted: 1 });

export const Deposit: Model<IDeposit> =
  (models.Deposit as Model<IDeposit> | undefined) ??
  model<IDeposit>("Deposit", depositSchema);
