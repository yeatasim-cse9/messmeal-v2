import { describe, expect, it } from "vitest";
import {
  assertBakiEditAllowed,
  assertBakiPaymentWithinRemaining,
  createBakiPaymentSchema,
  createExpenseSchema,
} from "@/lib/validators/expense";

const base = {
  date: "2026-12-10",
  desc: "চাল ডাল",
  category: "bazaar" as const,
  amountTaka: 1500,
};

describe("createExpenseSchema", () => {
  it("requires paidByMemberId for personal", () => {
    expect(
      createExpenseSchema.safeParse({ ...base, source: "personal" }).success,
    ).toBe(false);
    expect(
      createExpenseSchema.safeParse({
        ...base,
        source: "personal",
        paidByMemberId: null,
      }).success,
    ).toBe(false);
    expect(
      createExpenseSchema.safeParse({
        ...base,
        source: "personal",
        paidByMemberId: "abc",
      }).success,
    ).toBe(true);
  });

  it("allows null payer for shared and baki", () => {
    for (const source of ["shared", "baki"] as const) {
      expect(
        createExpenseSchema.safeParse({ ...base, source, paidByMemberId: null })
          .success,
      ).toBe(true);
    }
  });

  it("rejects zero or negative amountTaka", () => {
    for (const amountTaka of [0, -5]) {
      expect(
        createExpenseSchema.safeParse({ ...base, source: "shared", amountTaka })
          .success,
      ).toBe(false);
    }
  });
});

describe("createBakiPaymentSchema", () => {
  const pay = { expenseId: "e1", date: "2026-12-11", amountTaka: 500 };
  it("requires payer for personal, accepts shared without", () => {
    expect(
      createBakiPaymentSchema.safeParse({ ...pay, paidFrom: "personal" })
        .success,
    ).toBe(false);
    expect(
      createBakiPaymentSchema.safeParse({
        ...pay,
        paidFrom: "personal",
        paidByMemberId: "m1",
      }).success,
    ).toBe(true);
    expect(
      createBakiPaymentSchema.safeParse({ ...pay, paidFrom: "shared" }).success,
    ).toBe(true);
  });
});

describe("assertBakiEditAllowed", () => {
  const existing = { source: "baki", bakiPaidPaisa: 60000 };
  it("blocks source change and reducing below paid", () => {
    expect(() =>
      assertBakiEditAllowed(existing, { source: "shared", amountPaisa: 260000 }),
    ).toThrowError(expect.objectContaining({ code: "BAKI_LOCKED", statusCode: 409 }));
    expect(() =>
      assertBakiEditAllowed(existing, { source: "baki", amountPaisa: 50000 }),
    ).toThrowError(expect.objectContaining({ code: "BAKI_LOCKED" }));
  });
  it("allows increasing amount and edits before any payment", () => {
    expect(() =>
      assertBakiEditAllowed(existing, { source: "baki", amountPaisa: 300000 }),
    ).not.toThrow();
    expect(() =>
      assertBakiEditAllowed(
        { source: "baki", bakiPaidPaisa: 0 },
        { source: "shared", amountPaisa: 100 },
      ),
    ).not.toThrow();
  });
});

describe("assertBakiPaymentWithinRemaining", () => {
  it("blocks overpayment, allows exact and partial", () => {
    expect(() => assertBakiPaymentWithinRemaining(260000, 160000, 100001)).toThrowError(
      expect.objectContaining({ code: "OVERPAYMENT", statusCode: 400 }),
    );
    expect(() => assertBakiPaymentWithinRemaining(260000, 160000, 100000)).not.toThrow();
    expect(() => assertBakiPaymentWithinRemaining(260000, 160000, 1)).not.toThrow();
  });
});
