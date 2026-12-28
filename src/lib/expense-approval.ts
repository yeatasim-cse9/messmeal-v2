import type { ExpenseApprovalStatus, MessRole } from "@/types/domain";

/**
 * Task 37 shopper-submission rules (pure, unit-tested).
 * Manager/co-manager expenses are verified immediately (legacy behaviour);
 * a regular member's submission waits as "pending" and never enters the
 * ledger until a manager approves it.
 */
export function resolveExpenseSubmission(params: {
  role: MessRole;
  membershipId: string;
  source: "shared" | "personal" | "baki";
  paidByMemberId?: string | null;
}): {
  approvalStatus: ExpenseApprovalStatus;
  submittedByMemberId: string | null;
  paidByMemberId: string | null;
  auditAction: "EXPENSE_CREATED" | "EXPENSE_SUBMITTED";
} {
  const isMember = params.role === "member";
  return {
    approvalStatus: isMember ? "pending" : "verified",
    submittedByMemberId: isMember ? params.membershipId : null,
    // A member can never credit another member's personal pocket.
    paidByMemberId:
      params.source === "personal"
        ? isMember
          ? params.membershipId
          : (params.paidByMemberId ?? null)
        : null,
    auditAction: isMember ? "EXPENSE_SUBMITTED" : "EXPENSE_CREATED",
  };
}

/** Only verified (or legacy unset) expenses may enter the ledger. */
export function isLedgerExpense(
  approvalStatus: ExpenseApprovalStatus | undefined | null,
): boolean {
  return approvalStatus !== "pending" && approvalStatus !== "rejected";
}

/**
 * Edit/delete guard: managers/co-managers may modify anything; a member
 * may modify only their own submission while it is still pending.
 */
export function canModifyExpense(params: {
  role: MessRole;
  membershipId: string;
  approvalStatus: ExpenseApprovalStatus | undefined | null;
  submittedByMemberId?: string | null;
}): boolean {
  if (params.role === "manager" || params.role === "co_manager") return true;
  return (
    params.approvalStatus === "pending" &&
    params.submittedByMemberId === params.membershipId
  );
}

/** Bazaar duty auto-completes only on exact date+shopper+scheduled match. */
export function matchesAutoCompleteDuty(
  duty: { date: string; assignedMemberId: string; status: string },
  expense: { date: string; submittedByMemberId?: string | null },
): boolean {
  return (
    duty.status === "scheduled" &&
    duty.date === expense.date &&
    !!expense.submittedByMemberId &&
    duty.assignedMemberId === expense.submittedByMemberId
  );
}
