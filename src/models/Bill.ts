import { Schema, model, models, type Model, type Types } from "mongoose";
import { ISO_DATE_REGEX } from "@/types/domain";
import { positivePaisa } from "./shared";
import {
  RECEIPT_IMAGE_MAX_LENGTH,
  RECEIPT_IMAGE_REGEX,
} from "@/lib/validators/transparency";

export interface IBill {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  date: string;
  name: string;
  amountPaisa: number;
  /** Null means paid from the Mess Fund. */
  paidByMemberId: Types.ObjectId | null;
  /** Empty means split among all active members of that month. */
  splitAmongMemberIds: Types.ObjectId[];
  isPaid: boolean;
  paidAt: Date | null;
  /** Client-compressed receipt photo data URL, or null. */
  receiptImage?: string | null;
  isDeleted: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const billSchema = new Schema<IBill>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", required: true },
    date: {
      type: String,
      required: true,
      match: [ISO_DATE_REGEX, "date must be YYYY-MM-DD"],
    },
    name: { type: String, required: true, minlength: 2, trim: true },
    amountPaisa: positivePaisa,
    paidByMemberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      default: null,
    },
    splitAmongMemberIds: [
      { type: Schema.Types.ObjectId, ref: "MessMembership" },
    ],
    isPaid: { type: Boolean, default: false },
    paidAt: { type: Date, default: null },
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

billSchema.index({ messId: 1, monthId: 1, isDeleted: 1 });

export const Bill: Model<IBill> =
  (models.Bill as Model<IBill> | undefined) ??
  model<IBill>("Bill", billSchema);
