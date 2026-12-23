import { Schema, model, models, type Model, type Types } from "mongoose";
import { ISO_DATE_REGEX } from "@/types/domain";

export interface IMealEntry {
  messId: Types.ObjectId;
  monthId: Types.ObjectId;
  memberId: Types.ObjectId;
  date: string;
  breakfast: number;
  lunch: number;
  dinner: number;
  guestMeals: number;
  totalMeals: number;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const mealCount = { type: Number, min: 0, max: 5, default: 0 };

const mealEntrySchema = new Schema<IMealEntry>(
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
    breakfast: mealCount,
    lunch: mealCount,
    dinner: mealCount,
    guestMeals: { type: Number, min: 0, max: 20, default: 0 },
    totalMeals: { type: Number, min: 0, default: 0 },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

mealEntrySchema.pre("validate", function () {
  this.totalMeals =
    this.breakfast + this.lunch + this.dinner + this.guestMeals;
});

mealEntrySchema.index(
  { messId: 1, monthId: 1, memberId: 1, date: 1 },
  { unique: true },
);

export const MealEntry: Model<IMealEntry> =
  (models.MealEntry as Model<IMealEntry> | undefined) ??
  model<IMealEntry>("MealEntry", mealEntrySchema);
