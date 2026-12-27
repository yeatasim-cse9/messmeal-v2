import { z } from "zod";
import { getDhakaTodayISO } from "@/lib/date";
import { ISO_DATE_REGEX } from "@/types/domain";

/** Finite number in [min, max] that is an exact multiple of 0.5. */
export function halfStepNumber(min: number, max: number) {
  return z
    .number()
    .finite()
    .min(min)
    .max(max)
    .refine((v) => Math.round(v * 2) === v * 2, {
      message: "মিল ০.৫-এর গুণিতক হতে হবে",
    });
}

export const mealCountsSchema = z.object({
  breakfast: halfStepNumber(0, 5),
  lunch: halfStepNumber(0, 5),
  dinner: halfStepNumber(0, 5),
  guestMeals: halfStepNumber(0, 20),
});

/** Task 34: mess meal-slot config validation (manager PATCH). */
export const mealSlotConfigSchema = z.object({
  key: z
    .string()
    // camelCase allowed so the legacy `guestMeals` key stays valid.
    .regex(/^[a-z][a-zA-Z0-9_]{0,23}$/, "স্লটের কী ইংরেজি অক্ষর, সংখ্যা বা _ হতে হবে"),
  label: z.string().trim().min(1, "স্লটের নাম লিখুন").max(24),
  defaultCount: halfStepNumber(0, 5),
  max: z.number().min(1).max(20).optional(),
});

export const mealSlotsSchema = z
  .array(mealSlotConfigSchema)
  .min(1, "কমপক্ষে একটি মিল স্লট থাকতে হবে")
  .max(6, "সর্বোচ্চ ৬টি মিল স্লট রাখা যাবে")
  .refine((slots) => new Set(slots.map((s) => s.key)).size === slots.length, {
    message: "প্রতিটি স্লটের কী আলাদা হতে হবে",
  });

/** New `slots` record OR legacy fields — both accepted (Task 34). */
const slotPayloadSchema = z.object({
  breakfast: halfStepNumber(0, 5).optional(),
  lunch: halfStepNumber(0, 5).optional(),
  dinner: halfStepNumber(0, 5).optional(),
  guestMeals: halfStepNumber(0, 20).optional(),
  slots: z.record(z.string(), halfStepNumber(0, 20)).optional(),
});

export const bulkMealsSchema = z.object({
  date: z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে"),
  entries: z
    .array(slotPayloadSchema.extend({ memberId: z.string().min(1) }))
    .min(1)
    .max(200),
});

export const selfMealSchema = slotPayloadSchema.extend({
  date: z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে"),
});

export interface MealCounts {
  breakfast: number;
  lunch: number;
  dinner: number;
  guestMeals: number;
}
export type BulkMealsInput = z.infer<typeof bulkMealsSchema>;
export type SelfMealInput = z.infer<typeof selfMealSchema>;

/** Current hour (0–23) in Asia/Dhaka, independent of server timezone. */
function dhakaHour(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
}

function addDaysISO(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Member self-service cutoff (Asia/Dhaka): today/past is manager-only;
 * tomorrow locks once the Dhaka hour reaches `cutoffHour`; later dates
 * are always editable.
 */
export function canMemberSelfEditMeal(
  targetDateISO: string,
  cutoffHour: number,
  now: Date = new Date(),
): { allowed: boolean; reason?: string } {
  const todayDhaka = getDhakaTodayISO(now);
  if (targetDateISO <= todayDhaka) {
    return {
      allowed: false,
      reason: "আজকের বা আগের তারিখের মিল শুধু ম্যানেজার পরিবর্তন করতে পারবেন",
    };
  }
  const tomorrowDhaka = addDaysISO(todayDhaka, 1);
  if (targetDateISO === tomorrowDhaka && dhakaHour(now) >= cutoffHour) {
    return {
      allowed: false,
      reason: "আগামীকালের মিল পরিবর্তনের সময় শেষ হয়ে গেছে",
    };
  }
  return { allowed: true };
}

/** Sensible default date inside a month: today for current month, else 1st. */
export function defaultDateForMonth(monthKey: string): string {
  const today = getDhakaTodayISO();
  return today.startsWith(monthKey) ? today : `${monthKey}-01`;
}
