import { describe, expect, it } from "vitest";
import {
  canModifyExpense,
  isLedgerExpense,
  matchesAutoCompleteDuty,
  resolveExpenseSubmission,
} from "@/lib/expense-approval";
import { createExpenseSchema, reviewExpenseSchema } from "@/lib/validators/expense";
import { calculateMonthLedger } from "@/services/accounting";
import { assertCanCloseMonth } from "@/services/month-close";

describe("resolveExpenseSubmission (Task 37)", () => {
  it("member submission forces pending + submittedBy + EXPENSE_SUBMITTED", () => {
    expect(
      resolveExpenseSubmission({
        role: "member",
        membershipId: "m1",
        source: "shared",
      }),
    ).toEqual({
      approvalStatus: "pending",
      submittedByMemberId: "m1",
      paidByMemberId: null,
      auditAction: "EXPENSE_SUBMITTED",
    });
  });

  it("member cannot credit another member's personal pocket", () => {
    const r = resolveExpenseSubmission({
      role: "member",
      membershipId: "m1",
      source: "personal",
      paidByMemberId: "m2",
    });
    expect(r.paidByMemberId).toBe("m1");
    expect(r.approvalStatus).toBe("pending");
  });

  it("manager/co-manager stay verified with named payer (legacy behaviour)", () => {
    for (const role of ["manager", "co_manager"] as const) {
      const r = resolveExpenseSubmission({
        role,
        membershipId: "mgr",
        source: "personal",
        paidByMemberId: "m2",
      });
      expect(r.approvalStatus).toBe("verified");
      expect(r.paidByMemberId).toBe("m2");
      expect(r.submittedByMemberId).toBeNull();
      expect(r.auditAction).toBe("EXPENSE_CREATED");
    }
  });
});

describe("ledger exclusion until approved", () => {
  const expenses = [
    { category: "bazaar" as const, source: "shared" as const, paidByMemberId: null, amountPaisa: 100000, approvalStatus: "verified" as const },
    { category: "bazaar" as const, source: "shared" as const, paidByMemberId: null, amountPaisa: 50000, approvalStatus: "pending" as const },
    { category: "bazaar" as const, source: "shared" as const, paidByMemberId: null, amountPaisa: 30000, approvalStatus: "rejected" as const },
    // Legacy row without the field counts as verified.
    { category: "bazaar" as const, source: "shared" as const, paidByMemberId: null, amountPaisa: 20000, approvalStatus: undefined },
  ];
  const base = {
    members: ["m1", "m2"],
    memberNames: { m1: "ক", m2: "খ" },
    meals: [
      { memberId: "m1", date: "2026-12-01", totalMeals: 10 },
      { memberId: "m2", date: "2026-12-01", totalMeals: 10 },
    ],
    deposits: [
      { memberId: "m1", amountPaisa: 60000, status: "verified" as const },
      { memberId: "m2", amountPaisa: 60000, status: "verified" as const },
    ],
  };

  it("pending/rejected never alter meal rate; approval does", () => {
    const before = calculateMonthLedger({
      ...base,
      expenses: expenses.filter((e) => isLedgerExpense(e.approvalStatus)),
    });
    expect(before.foodCostPaisa).toBe(120000);
    expect(before.mealRatePaisa).toBe(6000);
    expect(before.reconciliationDeltaPaisa).toBe(0);

    const approved = expenses.map((e) =>
      e.approvalStatus === "pending" ? { ...e, approvalStatus: "verified" as const } : e,
    );
    const after = calculateMonthLedger({
      ...base,
      expenses: approved.filter((e) => isLedgerExpense(e.approvalStatus)),
    });
    expect(after.foodCostPaisa).toBe(170000);
    expect(after.mealRatePaisa).toBe(8500);
    expect(after.reconciliationDeltaPaisa).toBe(0);
  });
});

describe("canModifyExpense guard", () => {
  it("member edits only own pending; verified/rejected are manager-only", () => {
    const own = { role: "member" as const, membershipId: "m1", submittedByMemberId: "m1" };
    expect(canModifyExpense({ ...own, approvalStatus: "pending" })).toBe(true);
    expect(canModifyExpense({ ...own, approvalStatus: "verified" })).toBe(false);
    expect(canModifyExpense({ ...own, approvalStatus: "rejected" })).toBe(false);
    expect(
      canModifyExpense({ ...own, submittedByMemberId: "m2", approvalStatus: "pending" }),
    ).toBe(false);
    expect(
      canModifyExpense({
        role: "co_manager",
        membershipId: "mgr",
        approvalStatus: "verified",
        submittedByMemberId: "m1",
      }),
    ).toBe(true);
  });
});

describe("bazaar duty auto-complete match", () => {
  const expense = { date: "2026-12-10", submittedByMemberId: "m1" };
  it("matches scheduled duty same date + shopper only", () => {
    expect(
      matchesAutoCompleteDuty(
        { date: "2026-12-10", assignedMemberId: "m1", status: "scheduled" },
        expense,
      ),
    ).toBe(true);
    expect(
      matchesAutoCompleteDuty(
        { date: "2026-12-11", assignedMemberId: "m1", status: "scheduled" },
        expense,
      ),
    ).toBe(false);
    expect(
      matchesAutoCompleteDuty(
        { date: "2026-12-10", assignedMemberId: "m2", status: "scheduled" },
        expense,
      ),
    ).toBe(false);
    expect(
      matchesAutoCompleteDuty(
        { date: "2026-12-10", assignedMemberId: "m1", status: "missed" },
        expense,
      ),
    ).toBe(false);
  });
});

describe("assertCanCloseMonth pending expenses", () => {
  const clean = {
    monthStatus: "open",
    pendingDepositsPaisa: 0,
    bakiDuePaisa: 0,
    acknowledgeBaki: false,
    foodCostPaisa: 0,
    totalMeals: 0,
    reconciliationDeltaPaisa: 0,
  };
  it("blocks with PENDING_EXPENSES_EXIST, defaults to 0 for legacy callers", () => {
    expect(() =>
      assertCanCloseMonth({ ...clean, pendingExpensesPaisa: 50000 }),
    ).toThrowError(
      expect.objectContaining({ code: "PENDING_EXPENSES_EXIST", statusCode: 409 }),
    );
    expect(() => assertCanCloseMonth(clean)).not.toThrow();
    expect(() =>
      assertCanCloseMonth({ ...clean, pendingExpensesPaisa: 0 }),
    ).not.toThrow();
  });
});

describe("items + review validation", () => {
  const base = {
    date: "2026-12-10",
    desc: "বাজার",
    category: "bazaar" as const,
    source: "shared" as const,
    amountTaka: 350,
  };
  it("accepts itemized list, caps at 40, rejects negative item amount", () => {
    expect(
      createExpenseSchema.safeParse({
        ...base,
        items: [{ name: "চাল", qty: "৫ কেজি", amountPaisa: 35000 }],
      }).success,
    ).toBe(true);
    expect(
      createExpenseSchema.safeParse({
        ...base,
        items: Array.from({ length: 41 }, (_, i) => ({ name: `i${i}` })),
      }).success,
    ).toBe(false);
    expect(
      createExpenseSchema.safeParse({
        ...base,
        items: [{ name: "চাল", amountPaisa: -1 }],
      }).success,
    ).toBe(false);
  });
  it("review schema approve/reject only", () => {
    expect(reviewExpenseSchema.safeParse({ action: "approve" }).success).toBe(true);
    expect(
      reviewExpenseSchema.safeParse({ action: "reject", reason: "মেমো নেই" }).success,
    ).toBe(true);
    expect(reviewExpenseSchema.safeParse({ action: "delete" }).success).toBe(false);
  });
});
