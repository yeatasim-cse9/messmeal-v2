import "server-only";
import type { HydratedDocument } from "mongoose";
import type { IMess } from "@/models/Mess";
import type { IMessMembership } from "@/models/MessMembership";
import type { PublicMembership, PublicMess } from "./mess-types";
import type { MessRole } from "@/types/domain";

export function serializeMess(
  mess: HydratedDocument<IMess>,
  opts: { includeInviteCode?: boolean; role?: MessRole; activeMemberCount?: number } = {},
): PublicMess {
  return {
    id: String(mess._id),
    name: mess.name,
    ...(opts.includeInviteCode ? { inviteCode: mess.inviteCode } : {}),
    currency: mess.currency,
    plan: mess.plan,
    planExpiresAt: mess.planExpiresAt ? new Date(mess.planExpiresAt).toISOString() : null,
    mealCutoffHour: mess.mealCutoffHour,
    createdBy: String(mess.createdBy),
    ...(opts.role ? { role: opts.role } : {}),
    ...(opts.activeMemberCount !== undefined ? { activeMemberCount: opts.activeMemberCount } : {}),
    createdAt: mess.createdAt ? new Date(mess.createdAt).toISOString() : undefined,
    updatedAt: mess.updatedAt ? new Date(mess.updatedAt).toISOString() : undefined,
  };
}

export function serializeMembership(m: HydratedDocument<IMessMembership>): PublicMembership {
  return {
    id: String(m._id),
    messId: String(m.messId),
    userId: m.userId ? String(m.userId) : null,
    displayName: m.displayName,
    role: m.role,
    status: m.status,
    claimStatus: m.claimStatus,
    joinedAt: m.joinedAt ? new Date(m.joinedAt).toISOString() : undefined,
  };
}

export const canSeeInviteCode = (role: MessRole) => role === "manager" || role === "co_manager";
