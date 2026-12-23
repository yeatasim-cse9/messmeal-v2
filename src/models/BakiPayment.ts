import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  BAKI_PAY_SOURCES,
  ISO_DATE_REGEX,
  type BakiPaySource,
} from "@/types/domain";
import { positivePaisa } from "./shared";

export interface IBakiPayment {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  expenseId: Types.ObjectId;
  date: string;
  paidFrom: BakiPaySource;
  paidByMemberId: Types.ObjectId | null;
  amountPaisa: number;
  note?: string;
  isDeleted: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const bakiPaymentSchema = new Schema<IBakiPayment>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", required: true },
    expenseId: {
      type: Schema.Types.ObjectId,
      ref: "Expense",
      required: true,
    },
    date: {
      type: String,
      required: true,
      match: [ISO_DATE_REGEX, "date must be YYYY-MM-DD"],
    },
    paidFrom: { type: String, enum: BAKI_PAY_SOURCES, required: true },
    paidByMemberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      default: null,
      validate: {
        validator: function (this: unknown, v: Types.ObjectId | null) {
          return (this as IBakiPayment).paidFrom !== "personal" || v != null;
        },
        message: "paidByMemberId is required when paidFrom is personal",
      },
    },
    amountPaisa: positivePaisa,
    note: { type: String, trim: true },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

bakiPaymentSchema.index({ messId: 1, monthId: 1, expenseId: 1 });

export const BakiPayment: Model<IBakiPayment> =
  (models.BakiPayment as Model<IBakiPayment> | undefined) ??
  model<IBakiPayment>("BakiPayment", bakiPaymentSchema);
