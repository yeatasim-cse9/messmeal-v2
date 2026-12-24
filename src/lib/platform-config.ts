import { z } from "zod";
import { connectDB } from "./db";
import { PLAN_LIMITS, PRO_PRICING } from "./plans";
import { bdPhoneSchema } from "./validators/member";
import { PlatformConfig } from "@/models/PlatformConfig";

/**
 * Server-side platform configuration: the super-admin-editable singleton
 * (PlatformConfig, key "default") merged over the code defaults
 * (PLAN_LIMITS / PRO_PRICING) and the NEXT_PUBLIC_PAYMENT_* env numbers.
 * Do not import this from client components — it pulls in Mongoose.
 * `mergePlatformConfig` and `platformConfigPatchSchema` are pure and
 * unit-testable without a database.
 */

/** Stored document shape (all fields optional so partial docs merge). */
export interface PlatformConfigDoc {
  freeMaxActiveMembers?: number | null;
  proMonthlyAmountPaisa?: number | null;
  proMonthlyDays?: number | null;
  proYearlyAmountPaisa?: number | null;
  proYearlyDays?: number | null;
  bkashNumber?: string | null;
  nagadNumber?: string | null;
  paymentNoteBn?: string | null;
}

export interface ResolvedPlatformConfig {
  freeMaxActiveMembers: number;
  monthly: {
    cycle: "monthly";
    labelBn: string;
    amountPaisa: number;
    durationDays: number;
  };
  yearly: {
    cycle: "yearly";
    labelBn: string;
    amountPaisa: number;
    durationDays: number;
  };
  bkashNumber: string;
  nagadNumber: string;
  paymentNoteBn: string;
}

export type PlatformConfig = ResolvedPlatformConfig;

function clampInt(
  value: number | null | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function cleanString(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Merge a stored PlatformConfig document (or null/undefined) over the
 * defaults. Payment numbers fall back to the NEXT_PUBLIC_PAYMENT_* env
 * vars when the stored value is empty.
 */
export function mergePlatformConfig(
  doc?: PlatformConfigDoc | null,
): ResolvedPlatformConfig {
  return {
    freeMaxActiveMembers: clampInt(
      doc?.freeMaxActiveMembers,
      PLAN_LIMITS.free.maxActiveMembers,
      1,
      100,
    ),
    monthly: {
      cycle: "monthly",
      labelBn: PRO_PRICING.monthly.labelBn,
      amountPaisa: clampInt(
        doc?.proMonthlyAmountPaisa,
        PRO_PRICING.monthly.amountPaisa,
        100,
        10_000_000,
      ),
      durationDays: clampInt(
        doc?.proMonthlyDays,
        PRO_PRICING.monthly.durationDays,
        1,
        366,
      ),
    },
    yearly: {
      cycle: "yearly",
      labelBn: PRO_PRICING.yearly.labelBn,
      amountPaisa: clampInt(
        doc?.proYearlyAmountPaisa,
        PRO_PRICING.yearly.amountPaisa,
        100,
        100_000_000,
      ),
      durationDays: clampInt(
        doc?.proYearlyDays,
        PRO_PRICING.yearly.durationDays,
        1,
        3650,
      ),
    },
    bkashNumber:
      cleanString(doc?.bkashNumber) ||
      cleanString(process.env.NEXT_PUBLIC_PAYMENT_BKASH_NUMBER),
    nagadNumber:
      cleanString(doc?.nagadNumber) ||
      cleanString(process.env.NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER),
    paymentNoteBn: cleanString(doc?.paymentNoteBn),
  };
}

/**
 * Code/env defaults with no DB document — safe fallback for static
 * builds and pages that must render even when MongoDB is unreachable
 * (e.g. the landing page).
 */
export const DEFAULT_PLATFORM_CONFIG: ResolvedPlatformConfig =
  mergePlatformConfig(null);

/** Load the singleton config from MongoDB, merged over the defaults. */
export async function getPlatformConfig(): Promise<ResolvedPlatformConfig> {
  await connectDB();
  const doc = await PlatformConfig.findOne({ key: "default" }).lean();
  return mergePlatformConfig(doc);
}

/**
 * Super-admin PATCH payload. Prices arrive in taka (decimals allowed)
 * and are converted to integer paisa in the route. Every field is
 * optional, but at least one must be present.
 */
export const platformConfigPatchSchema = z
  .object({
    freeMaxActiveMembers: z
      .number()
      .int("ফ্রি সদস্য সীমা পূর্ণ সংখ্যা হতে হবে")
      .min(1, "ফ্রি সদস্য সীমা কমপক্ষে ১ জন হতে হবে")
      .max(100, "ফ্রি সদস্য সীমা সর্বোচ্চ ১০০ জন হতে পারে")
      .optional(),
    proMonthlyTaka: z
      .number()
      .finite("মাসিক প্রো মূল্য সঠিক নয়")
      .min(1, "মাসিক প্রো মূল্য কমপক্ষে ১ টাকা হতে হবে")
      .max(100_000, "মাসিক প্রো মূল্য সর্বোচ্চ ১,০০,০০০ টাকা হতে পারে")
      .optional(),
    proMonthlyDays: z
      .number()
      .int("মাসিক প্রো মেয়াদ পূর্ণ সংখ্যা হতে হবে")
      .min(1, "মাসিক প্রো মেয়াদ কমপক্ষে ১ দিন হতে হবে")
      .max(366, "মাসিক প্রো মেয়াদ সর্বোচ্চ ৩৬৬ দিন হতে পারে")
      .optional(),
    proYearlyTaka: z
      .number()
      .finite("বার্ষিক প্রো মূল্য সঠিক নয়")
      .min(1, "বার্ষিক প্রো মূল্য কমপক্ষে ১ টাকা হতে হবে")
      .max(1_000_000, "বার্ষিক প্রো মূল্য সর্বোচ্চ ১০,০০,০০০ টাকা হতে পারে")
      .optional(),
    proYearlyDays: z
      .number()
      .int("বার্ষিক প্রো মেয়াদ পূর্ণ সংখ্যা হতে হবে")
      .min(1, "বার্ষিক প্রো মেয়াদ কমপক্ষে ১ দিন হতে হবে")
      .max(3650, "বার্ষিক প্রো মেয়াদ সর্বোচ্চ ৩৬৫০ দিন হতে পারে")
      .optional(),
    bkashNumber: bdPhoneSchema,
    nagadNumber: bdPhoneSchema,
    paymentNoteBn: z
      .string()
      .trim()
      .max(500, "পেমেন্ট নোট সর্বোচ্চ ৫০০ অক্ষরের হতে পারে")
      .optional(),
  })
  .refine((body) => Object.values(body).some((v) => v !== undefined), {
    message: "কোনো পরিবর্তন দেওয়া হয়নি",
  });

export type PlatformConfigPatch = z.infer<typeof platformConfigPatchSchema>;
