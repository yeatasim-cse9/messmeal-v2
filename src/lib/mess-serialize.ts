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

export function serializeMembership(
  m: HydratedDocument<IMessMembership>,
  opts: { includeClaimCode?: boolean } = {},
): PublicMembership {
  return {
    id: String(m._id),
    messId: String(m.messId),
    userId: m.userId ? String(m.userId) : null,
    displayName: m.displayName,
    ...(m.phone ? { phone: m.phone } : {}),
    role: m.role,
    status: m.status,
    claimStatus: m.claimStatus,
    ...(opts.includeClaimCode && m.claimCode ? { claimCode: m.claimCode } : {}),
    joinedAt: m.joinedAt ? new Date(m.joinedAt).toISOString() : undefined,
    leftAt: m.leftAt ? new Date(m.leftAt).toISOString() : null,
  };
}

export const canSeeInviteCode = (role: MessRole) => role === "manager" || role === "co_manager";

import type { IBakiPayment } from "@/models/BakiPayment";
import type { IExpense } from "@/models/Expense";

export function serializeExpense(e: HydratedDocument<IExpense>) {
  return {
    id: String(e._id),
    date: e.date,
    desc: e.desc,
    category: e.category,
    source: e.source,
    paidByMemberId: e.paidByMemberId ? String(e.paidByMemberId) : null,
    amountPaisa: e.amountPaisa,
    bakiPaidPaisa: e.bakiPaidPaisa,
    bakiRemainingPaisa: e.source === "baki" ? e.amountPaisa - e.bakiPaidPaisa : 0,
    createdBy: String(e.createdBy),
  };
}

export function serializeBakiPayment(p: HydratedDocument<IBakiPayment>) {
  return {
    id: String(p._id),
    expenseId: String(p.expenseId),
    date: p.date,
    paidFrom: p.paidFrom,
    paidByMemberId: p.paidByMemberId ? String(p.paidByMemberId) : null,
    amountPaisa: p.amountPaisa,
    note: p.note ?? "",
    createdBy: String(p.createdBy),
  };
}

import type { IBill } from "@/models/Bill";
import type { IDeposit } from "@/models/Deposit";

export function serializeBill(b: HydratedDocument<IBill>) {
  return {
    id: String(b._id),
    date: b.date,
    name: b.name,
    amountPaisa: b.amountPaisa,
    paidByMemberId: b.paidByMemberId ? String(b.paidByMemberId) : null,
    splitAmongMemberIds: (b.splitAmongMemberIds ?? []).map(String),
    isPaid: b.isPaid ?? false,
    paidAt: b.paidAt ? new Date(b.paidAt).toISOString() : null,
    createdBy: String(b.createdBy),
  };
}

export function serializeDeposit(d: HydratedDocument<IDeposit>) {
  return {
    id: String(d._id),
    date: d.date,
    memberId: String(d.memberId),
    amountPaisa: d.amountPaisa,
    method: d.method,
    trxId: d.trxId ?? "",
    status: d.status,
    verifiedBy: d.verifiedBy ? String(d.verifiedBy) : null,
    createdBy: String(d.createdBy),
  };
}

import type { ISubscription } from "@/models/Subscription";

export function serializeSubscription(s: HydratedDocument<ISubscription>) {
  const raw = (s.rawPayload ?? {}) as Record<string, unknown>;
  return {
    id: String(s._id),
    messId: String(s.messId),
    plan: s.plan,
    gateway: s.gateway,
    trxId: s.trxId ?? "",
    amountPaisa: s.amountPaisa,
    status: s.status,
    validFrom: s.validFrom ? new Date(s.validFrom).toISOString() : null,
    validUntil: s.validUntil ? new Date(s.validUntil).toISOString() : null,
    billingCycle: typeof raw.billingCycle === "string" ? raw.billingCycle : null,
    method: typeof raw.method === "string" ? raw.method : null,
    senderPhone: typeof raw.senderPhone === "string" ? raw.senderPhone : null,
    requestedByName: typeof raw.requestedByName === "string" ? raw.requestedByName : null,
    requestedByEmail: typeof raw.requestedByEmail === "string" ? raw.requestedByEmail : null,
    note: typeof raw.note === "string" ? raw.note : "",
    createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
  };
}
