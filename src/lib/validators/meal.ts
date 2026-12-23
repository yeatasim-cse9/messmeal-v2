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

export const bulkMealsSchema = z.object({
  date: z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে"),
  entries: z
    .array(mealCountsSchema.extend({ memberId: z.string().min(1) }))
    .min(1)
    .max(200),
});

export const selfMealSchema = mealCountsSchema.extend({
  date: z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে"),
});

export type MealCounts = z.infer<typeof mealCountsSchema>;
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
