import { describe, expect, it } from "vitest";
import { getNextMonthKey } from "@/lib/date";
import { AppError } from "@/lib/errors";
import { reopenMonthSchema } from "@/lib/validators/month-close";
import type { MemberLedgerRow } from "@/services/accounting";
import {
  assertCanCloseMonth,
  assertCanReopenMonth,
  buildCarryForwardBalances,
} from "@/services/month-close";

describe("getNextMonthKey", () => {
  it("handles normal month", () => {
    expect(getNextMonthKey("2026-11")).toBe("2026-12");
    expect(getNextMonthKey("2026-01")).toBe("2026-02");
  });
  it("handles December -> January rollover", () => {
    expect(getNextMonthKey("2026-12")).toBe("2027-01");
  });
});

describe("assertCanCloseMonth", () => {
  const clean = {
    monthStatus: "open",
    pendingDepositsPaisa: 0,
    bakiDuePaisa: 0,
    acknowledgeBaki: false,
    foodCostPaisa: 0,
    totalMeals: 0,
    reconciliationDeltaPaisa: 0,
  };
  it("blocks already-locked month", () => {
    expect(() => assertCanCloseMonth({ ...clean, monthStatus: "locked" })).toThrowError(
      expect.objectContaining({ code: "ALREADY_LOCKED", statusCode: 409 }),
    );
  });
  it("blocks pending deposits", () => {
    expect(() =>
      assertCanCloseMonth({ ...clean, pendingDepositsPaisa: 50000 }),
    ).toThrowError(expect.objectContaining({ code: "PENDING_DEPOSITS_EXIST" }));
  });
  it("blocks unacknowledged baki", () => {
    expect(() => assertCanCloseMonth({ ...clean, bakiDuePaisa: 100000 })).toThrowError(
      expect.objectContaining({ code: "UNPAID_BAKI_WARNING" }),
    );
  });
  it("succeeds when clean or baki acknowledged", () => {
    expect(() => assertCanCloseMonth(clean)).not.toThrow();
    expect(() =>
      assertCanCloseMonth({ ...clean, bakiDuePaisa: 100000, acknowledgeBaki: true }),
    ).not.toThrow();
  });
  it("blocks bazaar expense with zero meals (400)", () => {
    expect(() =>
      assertCanCloseMonth({ ...clean, foodCostPaisa: 50000, totalMeals: 0 }),
    ).toThrowError(
      expect.objectContaining({ code: "ZERO_MEALS_WITH_BAZAAR", statusCode: 400 }),
    );
  });
  it("allows zero food cost with zero meals, and bazaar with meals", () => {
    expect(() =>
      assertCanCloseMonth({ ...clean, foodCostPaisa: 0, totalMeals: 0 }),
    ).not.toThrow();
    expect(() =>
      assertCanCloseMonth({ ...clean, foodCostPaisa: 50000, totalMeals: 10 }),
    ).not.toThrow();
  });
  it("blocks reconciliation mismatch, passes at zero", () => {
    expect(() =>
      assertCanCloseMonth({ ...clean, reconciliationDeltaPaisa: 1 }),
    ).toThrowError(
      expect.objectContaining({ code: "RECONCILIATION_MISMATCH", statusCode: 409 }),
    );
    expect(() =>
      assertCanCloseMonth({ ...clean, reconciliationDeltaPaisa: 0 }),
    ).not.toThrow();
  });
  it("throws AppError instances", () => {
    try {
      assertCanCloseMonth({ ...clean, monthStatus: "locked" });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
    }
  });
});

describe("buildCarryForwardBalances", () => {
  it("keeps positive & negative, omits zero", () => {
    const rows = [
      { memberId: "a", balancePaisa: 50000 },
      { memberId: "b", balancePaisa: -30000 },
      { memberId: "c", balancePaisa: 0 },
    ] as MemberLedgerRow[];
    expect(buildCarryForwardBalances(rows)).toEqual([
      { memberId: "a", amountPaisa: 50000 },
      { memberId: "b", amountPaisa: -30000 },
    ]);
  });
});

describe("reopenMonthSchema", () => {
  it("rejects reasons shorter than 5 chars", () => {
    expect(reopenMonthSchema.safeParse({ reason: "ভুল" }).success).toBe(false);
    expect(reopenMonthSchema.safeParse({ reason: "  ab  " }).success).toBe(false);
  });
  it("accepts valid reasons", () => {
    expect(
      reopenMonthSchema.safeParse({ reason: "একটি বাজার এন্ট্রি বাদ পড়েছিল" }).success,
    ).toBe(true);
  });
});

describe("assertCanReopenMonth", () => {
  it("blocks when not locked", () => {
    expect(() => assertCanReopenMonth({ monthStatus: "open" })).toThrowError(
      expect.objectContaining({ code: "NOT_LOCKED", statusCode: 409 }),
    );
    expect(() => assertCanReopenMonth({ monthStatus: "missing" })).toThrowError(
      expect.objectContaining({ code: "NOT_LOCKED" }),
    );
  });
  it("blocks when next month locked, passes otherwise", () => {
    expect(() =>
      assertCanReopenMonth({ monthStatus: "locked", nextMonthStatus: "locked" }),
    ).toThrowError(
      expect.objectContaining({ code: "NEXT_MONTH_LOCKED", statusCode: 409 }),
    );
    expect(() =>
      assertCanReopenMonth({ monthStatus: "locked", nextMonthStatus: "open" }),
    ).not.toThrow();
    expect(() =>
      assertCanReopenMonth({ monthStatus: "locked", nextMonthStatus: null }),
    ).not.toThrow();
  });
});
