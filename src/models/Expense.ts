import { Schema, model, models, type Model, type Types } from "mongoose";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_SOURCES,
  ISO_DATE_REGEX,
  isIntegerPaisa,
  type ExpenseCategory,
  type ExpenseSource,
} from "@/types/domain";
import { positivePaisa } from "./shared";
import {
  RECEIPT_IMAGE_MAX_LENGTH,
  RECEIPT_IMAGE_REGEX,
} from "@/lib/validators/transparency";

export interface IExpense {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  date: string;
  desc: string;
  category: ExpenseCategory;
  source: ExpenseSource;
  paidByMemberId: Types.ObjectId | null;
  amountPaisa: number;
  bakiPaidPaisa: number;
  /** Client-compressed receipt photo data URL, or null. */
  receiptImage?: string | null;
  isDeleted: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", required: true },
    date: {
      type: String,
      required: true,
      match: [ISO_DATE_REGEX, "date must be YYYY-MM-DD"],
    },
    desc: { type: String, required: true, minlength: 2, trim: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    source: { type: String, enum: EXPENSE_SOURCES, required: true },
    paidByMemberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      default: null,
      validate: {
        validator: function (this: unknown, v: Types.ObjectId | null) {
          return (this as IExpense).source !== "personal" || v != null;
        },
        message: "paidByMemberId is required when source is personal",
      },
    },
    amountPaisa: positivePaisa,
    bakiPaidPaisa: {
      type: Number,
      default: 0,
      validate: {
        validator: function (this: unknown, v: number) {
          return isIntegerPaisa(v) && v <= (this as IExpense).amountPaisa;
        },
        message:
          "bakiPaidPaisa must be a non-negative integer (paisa) not exceeding amountPaisa",
      },
    },
    receiptImage: {
      type: String,
      default: null,
      maxlength: RECEIPT_IMAGE_MAX_LENGTH,
      validate: {
        validator: (v: string | null | undefined) =>
          v == null || RECEIPT_IMAGE_REGEX.test(v),
        message: "receiptImage must be a jpeg/webp/png base64 data URL",
      },
    },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

expenseSchema.index({ messId: 1, monthId: 1, isDeleted: 1, date: -1 });

export const Expense: Model<IExpense> =
  (models.Expense as Model<IExpense> | undefined) ??
  model<IExpense>("Expense", expenseSchema);
