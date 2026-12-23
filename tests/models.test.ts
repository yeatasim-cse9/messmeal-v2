import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import {
  AuditLog,
  Deposit,
  Expense,
  MealEntry,
  MessMembership,
  Month,
} from "@/models";
import {
  ISO_DATE_REGEX,
  MONTH_KEY_REGEX,
  isIntegerPaisa,
  isSignedIntegerPaisa,
} from "@/types/domain";

const oid = () => new Types.ObjectId();

function baseExpense(overrides: Record<string, unknown> = {}) {
  return new Expense({
    messId: oid(),
    monthId: oid(),
    date: "2026-12-01",
    desc: "Bazaar",
    category: "bazaar",
    source: "shared",
    amountPaisa: 50000,
    createdBy: oid(),
    ...overrides,
  });
}

describe("paisa helpers", () => {
  it("isIntegerPaisa accepts non-negative integers only", () => {
    expect(isIntegerPaisa(0)).toBe(true);
    expect(isIntegerPaisa(1250)).toBe(true);
    expect(isIntegerPaisa(12.5)).toBe(false);
    expect(isIntegerPaisa(-100)).toBe(false);
    expect(isIntegerPaisa("100")).toBe(false);
  });

  it("isSignedIntegerPaisa allows negative integers", () => {
    expect(isSignedIntegerPaisa(-5000)).toBe(true);
    expect(isSignedIntegerPaisa(12.5)).toBe(false);
  });

  it("regexes validate month keys and ISO dates", () => {
    expect(MONTH_KEY_REGEX.test("2026-12")).toBe(true);
    expect(MONTH_KEY_REGEX.test("2026-13")).toBe(false);
    expect(ISO_DATE_REGEX.test("2026-12-31")).toBe(true);
    expect(ISO_DATE_REGEX.test("2026-12-32")).toBe(false);
  });
});

describe("money validation", () => {
  it("rejects float amountPaisa", () => {
    const err = baseExpense({ amountPaisa: 12.5 }).validateSync();
    expect(err?.errors.amountPaisa).toBeDefined();
  });

  it("rejects negative amountPaisa", () => {
    const err = baseExpense({ amountPaisa: -100 }).validateSync();
    expect(err?.errors.amountPaisa).toBeDefined();
  });

  it("rejects zero amountPaisa on Expense and Deposit", () => {
    expect(baseExpense({ amountPaisa: 0 }).validateSync()?.errors.amountPaisa).toBeDefined();
    const deposit = new Deposit({
      messId: oid(),
      monthId: oid(),
      memberId: oid(),
      date: "2026-12-01",
      amountPaisa: 0,
      method: "bKash",
      createdBy: oid(),
    });
    expect(deposit.validateSync()?.errors.amountPaisa).toBeDefined();
  });

  it("accepts a valid integer amountPaisa", () => {
    expect(baseExpense().validateSync()).toBeUndefined();
  });
});

describe("MealEntry", () => {
  it("auto-computes totalMeals in pre-validate", async () => {
    const entry = new MealEntry({
      messId: oid(),
      monthId: oid(),
      memberId: oid(),
      date: "2026-12-01",
      breakfast: 1,
      lunch: 2,
      dinner: 1,
      guestMeals: 3,
      updatedBy: oid(),
    });
    await entry.validate();
    expect(entry.totalMeals).toBe(7);
  });

  it("rejects meal counts above the cap", () => {
    const entry = new MealEntry({
      messId: oid(),
      monthId: oid(),
      memberId: oid(),
      date: "2026-12-01",
      lunch: 6,
      updatedBy: oid(),
    });
    expect(entry.validateSync()?.errors.lunch).toBeDefined();
  });
});

describe("Expense rules", () => {
  it("requires paidByMemberId when source is personal", () => {
    const err = baseExpense({ source: "personal" }).validateSync();
    expect(err?.errors.paidByMemberId).toBeDefined();
  });

  it("accepts personal expense with paidByMemberId", () => {
    const doc = baseExpense({ source: "personal", paidByMemberId: oid() });
    expect(doc.validateSync()).toBeUndefined();
  });

  it("rejects bakiPaidPaisa greater than amountPaisa", () => {
    const err = baseExpense({
      source: "baki",
      amountPaisa: 10000,
      bakiPaidPaisa: 10001,
    }).validateSync();
    expect(err?.errors.bakiPaidPaisa).toBeDefined();
  });

  it("rejects float bakiPaidPaisa", () => {
    const err = baseExpense({ bakiPaidPaisa: 10.5 }).validateSync();
    expect(err?.errors.bakiPaidPaisa).toBeDefined();
  });
});

describe("Month", () => {
  it("rejects invalid monthKey 2026-13", () => {
    const month = new Month({ messId: oid(), monthKey: "2026-13" });
    expect(month.validateSync()?.errors.monthKey).toBeDefined();
  });

  it("allows signed openingBalances", () => {
    const month = new Month({
      messId: oid(),
      monthKey: "2026-12",
      openingBalances: [
        { memberId: oid(), amountPaisa: -25000 },
        { memberId: oid(), amountPaisa: 10000 },
      ],
    });
    expect(month.validateSync()).toBeUndefined();
  });

  it("rejects float opening balance", () => {
    const month = new Month({
      messId: oid(),
      monthKey: "2026-12",
      openingBalances: [{ memberId: oid(), amountPaisa: 12.5 }],
    });
    const err = month.validateSync();
    expect(err).toBeDefined();
    expect(Object.keys(err?.errors ?? {}).join(",")).toContain("amountPaisa");
  });
});

describe("MessMembership", () => {
  it("allows userId null for unclaimed pre-added members", () => {
    const member = new MessMembership({
      messId: oid(),
      userId: null,
      displayName: "Rahim",
    });
    expect(member.validateSync()).toBeUndefined();
    expect(member.claimStatus).toBe("unclaimed");
    expect(member.status).toBe("active");
    expect(member.role).toBe("member");
  });
});

describe("AuditLog immutability", () => {
  it("registers pre-hooks blocking update/delete operations", () => {
    const hooks = (
      AuditLog.schema as unknown as {
        s: { hooks: { _pres: Map<string, unknown[]> } };
      }
    ).s.hooks._pres;
    for (const op of [
      "updateOne",
      "updateMany",
      "findOneAndUpdate",
      "deleteOne",
      "deleteMany",
      "findOneAndDelete",
    ]) {
      expect(hooks.get(op)?.length ?? 0, `pre(${op}) hook`).toBeGreaterThan(0);
    }
  });

  it("has createdAt but no updatedAt timestamp", () => {
    expect(AuditLog.schema.path("createdAt")).toBeDefined();
    expect(AuditLog.schema.path("updatedAt")).toBeUndefined();
  });
});
