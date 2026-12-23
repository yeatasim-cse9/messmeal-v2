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

export function assertCanAddMember(mess: PlanMess, currentActiveCount: number): void {
  const limit = PLAN_LIMITS[effectivePlan(mess)].maxActiveMembers;
  if (currentActiveCount >= limit) {
    throw new AppError(
      402,
      "PLAN_LIMIT_REACHED",
      "ফ্রি প্ল্যানে সর্বোচ্চ ৫ জন সদস্য রাখা যায়। আরও সদস্যের জন্য প্রো প্ল্যান নিন।",
    );
  }
}
