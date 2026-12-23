import { describe, expect, it } from "vitest";
import {
  createBillSchema,
  createDepositSchema,
  selfDepositSchema,
  updateDepositSchema,
} from "@/lib/validators/bill-deposit";

describe("createBillSchema", () => {
  it("accepts valid bill with optional payer and split array", () => {
    const parsed = createBillSchema.parse({
      date: "2026-12-05",
      name: "ইন্টারনেট",
      amountTaka: 800,
      paidByMemberId: null,
      splitAmongMemberIds: ["a", "b", "c"],
    });
    expect(parsed.splitAmongMemberIds).toHaveLength(3);
    expect(parsed.paidByMemberId).toBeNull();
  });

  it("defaults splitAmongMemberIds to [] and rejects bad date/amount", () => {
    const parsed = createBillSchema.parse({ date: "2026-12-05", name: "পানি", amountTaka: 300 });
    expect(parsed.splitAmongMemberIds).toEqual([]);
    expect(() =>
      createBillSchema.parse({ date: "05-12-2026", name: "পানি", amountTaka: 300 }),
    ).toThrow();
    expect(() =>
      createBillSchema.parse({ date: "2026-12-05", name: "পানি", amountTaka: 0 }),
    ).toThrow();
    expect(() =>
      createBillSchema.parse({ date: "2026-12-05", name: "পানি", amountTaka: -50 }),
    ).toThrow();
  });
});

describe("selfDepositSchema TrxID rules", () => {
  it.each(["bKash", "Nagad", "Rocket", "bank"] as const)(
    "requires trxId >= 4 chars for %s",
    (method) => {
      expect(() =>
        selfDepositSchema.parse({ date: "2026-12-05", amountTaka: 1000, method, trxId: "" }),
      ).toThrow();
      expect(() =>
        selfDepositSchema.parse({ date: "2026-12-05", amountTaka: 1000, method, trxId: "AB1" }),
      ).toThrow();
      expect(
        selfDepositSchema.parse({ date: "2026-12-05", amountTaka: 1000, method, trxId: "9HX7K2" }).trxId,
      ).toBe("9HX7K2");
    },
  );

  it("allows empty trxId for cash", () => {
    expect(
      selfDepositSchema.parse({ date: "2026-12-05", amountTaka: 1000, method: "cash" }).method,
    ).toBe("cash");
  });
});

describe("createDepositSchema & updateDepositSchema", () => {
  it("validates create and rejects invalid method / negative amount", () => {
    expect(
      createDepositSchema.parse({
        date: "2026-12-05", memberId: "m1", amountTaka: 2000, method: "bKash", trxId: "TX123",
      }).memberId,
    ).toBe("m1");
    expect(() =>
      createDepositSchema.parse({
        date: "2026-12-05", memberId: "m1", amountTaka: 2000, method: "paypal",
      }),
    ).toThrow();
    expect(() =>
      createDepositSchema.parse({
        date: "2026-12-05", memberId: "m1", amountTaka: -100, method: "cash",
      }),
    ).toThrow();
  });

  it("accepts verify/reject actions and field edits", () => {
    expect(updateDepositSchema.parse({ action: "verify" })).toEqual({ action: "verify" });
    expect(updateDepositSchema.parse({ action: "reject" })).toEqual({ action: "reject" });
    expect(() => updateDepositSchema.parse({ action: "delete" })).toThrow();
    const edit = updateDepositSchema.parse({
      date: "2026-12-06", memberId: "m2", amountTaka: 1500, method: "Nagad", trxId: "NG999",
    });
    expect("amountTaka" in edit && edit.amountTaka).toBe(1500);
  });
});
