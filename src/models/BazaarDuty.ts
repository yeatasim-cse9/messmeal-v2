import { Schema, model, models, type Model, type Types } from "mongoose";
import { ISO_DATE_REGEX } from "@/types/domain";
import { BAZAAR_DUTY_STATUSES } from "@/lib/validators/transparency";

export type BazaarDutyStatus = (typeof BAZAAR_DUTY_STATUSES)[number];

/**
 * Bazaar (market shopping) duty roster entry for one day of a month.
 * Purely organizational — never affects accounting math.
 */
export interface IBazaarDuty {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  date: string;
  assignedMemberId: Types.ObjectId;
  status: BazaarDutyStatus;
  note: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const bazaarDutySchema = new Schema<IBazaarDuty>(
  {
    messId: { type: Schema.Types.ObjectId, ref: "Mess", required: true },
    monthId: { type: Schema.Types.ObjectId, ref: "Month", required: true },
    date: {
      type: String,
      required: true,
      match: [ISO_DATE_REGEX, "date must be YYYY-MM-DD"],
    },
    assignedMemberId: {
      type: Schema.Types.ObjectId,
      ref: "MessMembership",
      required: true,
    },
    status: { type: String, enum: BAZAAR_DUTY_STATUSES, default: "scheduled" },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

bazaarDutySchema.index({ messId: 1, monthId: 1, date: 1 });

export const BazaarDuty: Model<IBazaarDuty> =
  (models.BazaarDuty as Model<IBazaarDuty> | undefined) ??
  model<IBazaarDuty>("BazaarDuty", bazaarDutySchema);
