import { toBnDigits } from "./date";
import { AppError } from "./errors";
import type { SubscriptionPlan } from "@/types/domain";

export const PLAN_LIMITS = {
  free: { maxActiveMembers: 5, historyMonths: 3 },
  pro: { maxActiveMembers: Number.POSITIVE_INFINITY, historyMonths: Number.POSITIVE_INFINITY },
} as const;

export interface PlanMess {
  plan: SubscriptionPlan;
  planExpiresAt?: Date | string | null;
}

export function isProActive(mess: PlanMess, now: Date = new Date()): boolean {
  if (mess.plan !== "pro") return false;
  if (!mess.planExpiresAt) return true;
  return new Date(mess.planExpiresAt).getTime() > now.getTime();
}

export function effectivePlan(mess: PlanMess, now: Date = new Date()): SubscriptionPlan {
  return isProActive(mess, now) ? "pro" : "free";
}

export function assertCanAddMember(
  mess: PlanMess,
  currentActiveCount: number,
  freeMaxActiveMembers: number = PLAN_LIMITS.free.maxActiveMembers,
): void {
  // Pro (while active) is unlimited; free uses the platform-configured
  // limit, defaulting to the code default when none is passed.
  if (isProActive(mess)) return;
  const limit =
    Number.isFinite(freeMaxActiveMembers) && freeMaxActiveMembers > 0
      ? Math.floor(freeMaxActiveMembers)
      : PLAN_LIMITS.free.maxActiveMembers;
  if (currentActiveCount >= limit) {
    throw new AppError(
      402,
      "PLAN_LIMIT_REACHED",
      `ফ্রি প্ল্যানে সর্বোচ্চ ${toBnDigits(limit)} জন সদস্য রাখা যায়। আরও সদস্যের জন্য প্রো প্ল্যান নিন।`,
    );
  }
}

export const PRO_PRICING = {
  monthly: { cycle: "monthly", labelBn: "প্রো মাসিক", amountPaisa: 9900, durationDays: 30 },
  yearly: { cycle: "yearly", labelBn: "প্রো বার্ষিক", amountPaisa: 99900, durationDays: 365 },
} as const;

export type BillingCycle = keyof typeof PRO_PRICING;

export function computeProValidUntil(
  currentPlanExpiresAt: Date | null | undefined,
  durationDays: number,
  now: Date = new Date(),
): Date {
  const base =
    currentPlanExpiresAt && currentPlanExpiresAt.getTime() > now.getTime()
      ? currentPlanExpiresAt
      : now;
  return new Date(base.getTime() + durationDays * 24 * 60 * 60 * 1000);
}

export function getEffectivePlan(
  mess: { plan: string; planExpiresAt?: Date | null },
  now: Date = new Date(),
): { plan: "free" | "pro"; isExpired: boolean; daysRemaining: number } {
  if (mess.plan !== "pro") return { plan: "free", isExpired: false, daysRemaining: 0 };
  if (!mess.planExpiresAt) return { plan: "pro", isExpired: false, daysRemaining: 0 };
  const ms = new Date(mess.planExpiresAt).getTime() - now.getTime();
  if (ms <= 0) return { plan: "free", isExpired: true, daysRemaining: 0 };
  return { plan: "pro", isExpired: false, daysRemaining: Math.ceil(ms / 86400000) };
}
