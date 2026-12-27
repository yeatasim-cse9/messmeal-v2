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
  /** Task 34: custom slot values; legacy fields kept mirrored. */
  customSlots?: Map<string, number>;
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
    customSlots: { type: Map, of: Number, default: undefined },
    totalMeals: { type: Number, min: 0, default: 0 },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

mealEntrySchema.pre("validate", function () {
  const custom =
    this.customSlots instanceof Map
      ? Object.fromEntries(this.customSlots.entries())
      : ((this.customSlots ?? {}) as Record<string, number>);
  if (Object.keys(custom).length > 0) {
    // Custom config: total is the slot sum; mirror legacy keys present.
    if (typeof custom.breakfast === "number") this.breakfast = custom.breakfast;
    if (typeof custom.lunch === "number") this.lunch = custom.lunch;
    if (typeof custom.dinner === "number") this.dinner = custom.dinner;
    if (typeof custom.guestMeals === "number") this.guestMeals = custom.guestMeals;
    this.totalMeals = Number(
      Object.values(custom)
        .reduce((sum, v) => sum + (typeof v === "number" ? v : 0), 0)
        .toFixed(2),
    );
  } else {
    this.totalMeals =
      this.breakfast + this.lunch + this.dinner + this.guestMeals;
  }
});

mealEntrySchema.index(
  { messId: 1, monthId: 1, memberId: 1, date: 1 },
  { unique: true },
);

export const MealEntry: Model<IMealEntry> =
  (models.MealEntry as Model<IMealEntry> | undefined) ??
  model<IMealEntry>("MealEntry", mealEntrySchema);
