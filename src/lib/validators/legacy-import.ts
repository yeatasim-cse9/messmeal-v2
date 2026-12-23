import { z } from "zod";
import { ISO_DATE_REGEX, MONTH_KEY_REGEX } from "@/types/domain";

/**
 * Strict schema for legacy messmeal-v2 single-file JSON backups
 * (legacy/v2-prototype/index.html demoState/backup shape):
 * { version: 2, theme, demo, members: [{id,name,phone,joined}],
 *   months: { "YYYY-MM": { meals: [{id,date,memberId,count}],
 *     expenses: [{id,date,desc,category,amount,source,paidBy}],
 *     bills: [{id,name,amount,paidBy}],
 *     deposits: [{id,date,memberId,amount,method}] } }, audit: [...] }
 * Amounts are in Taka in the legacy file.
 */

const amountTaka = z.number().finite().positive().max(10_000_000);
const date = z.string().regex(ISO_DATE_REGEX, "তারিখের ফরম্যাট YYYY-MM-DD হতে হবে");
const legacyId = z.string().trim().min(1).max(64);

export const legacyMemberSchema = z.object({
  id: legacyId,
  name: z.string().trim().min(2).max(50),
  phone: z.string().trim().max(20).optional().default(""),
  joined: date.optional(),
});

export const legacyMealSchema = z.object({
  id: legacyId.optional(),
  date,
  memberId: legacyId,
  count: z
    .number()
    .finite()
    .min(0)
    .max(25)
    .refine((v) => Math.round(v * 2) === v * 2, {
      message: "মিলের সংখ্যা ০.৫-এর গুণিতক হতে হবে",
    }),
});

export const legacyExpenseSchema = z.object({
  id: legacyId.optional(),
  date,
  desc: z.string().trim().min(2).max(120),
  category: z.enum(["bazaar", "other"]),
  amount: amountTaka,
  source: z.enum(["shared", "personal", "baki"]),
  paidBy: z.string().trim().max(64).optional().default(""),
});

export const legacyBillSchema = z.object({
  id: legacyId.optional(),
  name: z.string().trim().min(2).max(80),
  amount: amountTaka,
  paidBy: z.string().trim().max(64).optional().default(""),
});

export const legacyDepositSchema = z.object({
  id: legacyId.optional(),
  date,
  memberId: legacyId,
  amount: amountTaka,
  method: z
    .enum(["bKash", "Nagad", "Rocket", "cash", "bank", "নগদ", "ব্যাংক"])
    .optional()
    .default("নগদ"),
});

export const legacyMonthSchema = z.object({
  meals: z.array(legacyMealSchema).max(2000).default([]),
  expenses: z.array(legacyExpenseSchema).max(1000).default([]),
  bills: z.array(legacyBillSchema).max(1000).default([]),
  deposits: z.array(legacyDepositSchema).max(1000).default([]),
});

const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export const legacyV2BackupSchema = z
  .object({
    version: z.literal(2),
    theme: z.string().max(20).optional(),
    demo: z.boolean().optional(),
    members: z.array(legacyMemberSchema).max(50),
    months: z
      .custom<Record<string, unknown>>(
        (v) => isPlainObject(v),
        "months একটি object হতে হবে",
      )
      .superRefine((months, ctx) => {
        const keys = Object.keys(months);
        if (keys.length > 36) {
          ctx.addIssue({
            code: "custom",
            message: "সর্বোচ্চ ৩৬ মাসের data import করা যাবে",
          });
        }
        for (const key of keys) {
          if (PROTO_KEYS.has(key)) {
            ctx.addIssue({
              code: "custom",
              message: `নিষিদ্ধ key: ${key}`,
              path: [key],
            });
          } else if (!MONTH_KEY_REGEX.test(key)) {
            ctx.addIssue({
              code: "custom",
              message: `মাসের key সঠিক নয়: ${key}`,
              path: [key],
            });
          }
        }
      })
      .pipe(z.record(z.string(), legacyMonthSchema)),
    audit: z.array(z.unknown()).max(5000).optional(),
  })
  .superRefine((backup, ctx) => {
    const ids = new Set<string>();
    backup.members.forEach((m, i) => {
      if (ids.has(m.id)) {
        ctx.addIssue({
          code: "custom",
          message: `সদস্যের id ডুপ্লিকেট: ${m.id}`,
          path: ["members", i, "id"],
        });
      }
      ids.add(m.id);
    });
  });

export type LegacyV2Backup = z.infer<typeof legacyV2BackupSchema>;

/**
 * Distribute a legacy daily meal count into B/L/D/Guest slots without
 * losing any half-meal: 3 -> 1/1/1/0, 2.5 -> 0.5/1/1/0,
 * 2 -> 0/1/1/0, 4.5 -> 0.5/1/1/2.
 */
export function mapLegacyMealCountToSlots(count: number): {
  breakfast: number;
  lunch: number;
  dinner: number;
  guestMeals: number;
} {
  const total = Math.max(0, Math.round(count * 2) / 2);
  let breakfast = 0;
  let lunch = 0;
  let dinner = 0;
  let guestMeals = 0;
  let remaining = total;
  // Lunch and dinner are the core meals; breakfast is the half step.
  lunch = Math.min(1, remaining);
  remaining -= lunch;
  dinner = Math.min(1, remaining);
  remaining -= dinner;
  breakfast = Math.min(1, remaining);
  remaining -= breakfast;
  guestMeals = Math.max(0, remaining);
  // 2.5 should read as half breakfast + full lunch/dinner, not
  // full breakfast + half guest: rebalance a trailing half into breakfast.
  if (guestMeals % 1 === 0.5 && breakfast === 1) {
    breakfast = 0.5;
    guestMeals += 0.5;
  }
  return { breakfast, lunch, dinner, guestMeals };
}

export function mapLegacyDepositMethod(
  method: string,
): "bKash" | "Nagad" | "Rocket" | "cash" | "bank" {
  switch (method) {
    case "bKash":
    case "Nagad":
    case "Rocket":
    case "bank":
      return method;
    case "ব্যাংক":
      return "bank";
    default:
      return "cash";
  }
}
