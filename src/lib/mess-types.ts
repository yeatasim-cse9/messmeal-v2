import type { MessRole, SubscriptionPlan } from "@/types/domain";

export interface PublicMess {
  id: string;
  name: string;
  inviteCode?: string;
  currency: string;
  plan: SubscriptionPlan;
  planExpiresAt: string | null;
  mealCutoffHour: number;
  createdBy: string;
  role?: MessRole;
  activeMemberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicMembership {
  id: string;
  messId: string;
  userId: string | null;
  displayName: string;
  phone?: string;
  role: MessRole;
  status: string;
  claimStatus: string;
  claimCode?: string;
  joinedAt?: string;
  leftAt?: string | null;
}
