import { describe, expect, it } from "vitest";
import {
  allocateEqualPaisa,
  allocateProportionalPaisa,
  formatBDT,
  paisaToTaka,
  takaToPaisa,
} from "@/lib/money";
import {
  calculateMonthLedger,
  type LedgerInput,
} from "@/services/accounting";
import {
  BAKI_SHOP_ID,
  MESS_FUND_ID,
  calculateFundSettlement,
  calculateMinCashFlowSettlement,
} from "@/services/settlement";

const sum = (r: Record<string, number>) =>
  Object.values(r).reduce((a, b) => a + b, 0);

describe("money helpers", () => {
  it("converts taka <-> paisa safely", () => {
    expect(takaToPaisa(54.25)).toBe(5425);
    expect(takaToPaisa(0.1 + 0.2)).toBe(30);
    expect(() => takaToPaisa(Number.NaN)).toThrow();
    expect(() => takaToPaisa(Number.POSITIVE_INFINITY)).toThrow();
    expect(paisaToTaka(5425)).toBe(54.25);
  });

  it("formats BDT with South Asian grouping", () => {
    expect(formatBDT(12500000)).toBe("৳১,২৫,০০০");
    expect(formatBDT(5425)).toBe("৳৫৪.২৫");
    expect(formatBDT(5425, { decimals: 0 })).toBe("৳৫৪");
    expect(formatBDT(50000, { decimals: 2 })).toBe("৳৫০০.০০");
    expect(formatBDT(-50000)).toBe("-৳৫০০");
    expect(formatBDT(50000, { signed: true })).toBe("+৳৫০০");
    expect(formatBDT(0)).toBe("৳০");
  });

  it("allocateEqualPaisa: exact largest-remainder, zero drift", () => {
    expect(allocateEqualPaisa(10000, ["a", "b", "c"])).toEqual({
      a: 3334,
      b: 3333,
      c: 3333,
    });
    expect(sum(allocateEqualPaisa(99991, ["a", "b", "c", "d", "e", "f", "g"]))).toBe(99991);
    expect(allocateEqualPaisa(1000, [])).toEqual({});
    expect(allocateEqualPaisa(0, ["a", "b"])).toEqual({ a: 0, b: 0 });
  });

  it("allocateProportionalPaisa: exact sum, zero weights get nothing", () => {
    const shares = allocateProportionalPaisa(10000, [
      { key: "a", weight: 1 },
      { key: "b", weight: 2 },
      { key: "c", weight: 0 },
    ]);
    expect(sum(shares)).toBe(10000);
    expect(shares.c).toBe(0);
    expect(shares).toEqual({ a: 3333, b: 6667, c: 0 });
    expect(
      allocateProportionalPaisa(5000, [
        { key: "a", weight: 0 },
        { key: "b", weight: 0 },
      ]),
    ).toEqual({ a: 0, b: 0 });
    // Fractional meal weights still sum exactly.
    expect(
      sum(
        allocateProportionalPaisa(123457, [
          { key: "a", weight: 30.5 },
          { key: "b", weight: 27 },
          { key: "c", weight: 31.5 },
        ]),
      ),
    ).toBe(123457);
  });
});

describe("calculateMonthLedger", () => {
  it("৳100 other-cost split 3 ways: 3334/3333/3333, delta 0", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b", "c"],
      expenses: [{ category: "other", source: "shared", amountPaisa: 10000 }],
      deposits: [
        { memberId: "a", amountPaisa: 10000, status: "verified" },
      ],
    });
    expect(ledger.members.map((m) => m.otherSharePaisa)).toEqual([3334, 3333, 3333]);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
  });

  it("classic 5-member mess: mixed sources reconcile to 0", () => {
    const members = ["a", "b", "c", "d", "e"];
    const input: LedgerInput = {
      members,
      meals: members.map((memberId, i) => ({
        memberId,
        date: "2026-12-01",
        totalMeals: 60 - i * 5,
      })),
      deposits: members.map((memberId) => ({
        memberId,
        amountPaisa: 300000,
        status: "verified" as const,
      })),
      expenses: [
        { category: "bazaar", source: "shared", amountPaisa: 900000 },
        { category: "bazaar", source: "personal", paidByMemberId: "b", amountPaisa: 120000 },
        { category: "bazaar", source: "baki", amountPaisa: 200000 },
        { category: "other", source: "shared", amountPaisa: 50001 },
        { category: "other", source: "personal", paidByMemberId: "d", amountPaisa: 30000 },
      ],
      bakiPayments: [
        { paidFrom: "shared", amountPaisa: 80000 },
        { paidFrom: "personal", paidByMemberId: "c", amountPaisa: 20000 },
      ],
      bills: [
        { amountPaisa: 150000, paidByMemberId: null },
        { amountPaisa: 60000, paidByMemberId: "a", splitAmongMemberIds: ["a", "b", "c"] },
      ],
    };
    const ledger = calculateMonthLedger(input);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
    expect(ledger.foodCostPaisa).toBe(1220000);
    expect(ledger.bakiDuePaisa).toBe(100000);
    expect(
      ledger.members.reduce((s, m) => s + m.foodCostPaisa, 0),
    ).toBe(ledger.foodCostPaisa);
    expect(
      ledger.members.reduce((s, m) => s + m.utilitySharePaisa, 0),
    ).toBe(ledger.utilityTotalPaisa);
    expect(ledger.members.find((m) => m.memberId === "b")!.personalPaidPaisa).toBe(120000);
    expect(ledger.members.find((m) => m.memberId === "c")!.personalPaidPaisa).toBe(20000);
    expect(ledger.members.find((m) => m.memberId === "a")!.billPaidPaisa).toBe(60000);
  });

  it("baki: ৳2,600 created, ৳1,000 shared + ৳600 personal repaid", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b"],
      meals: [
        { memberId: "a", date: "2026-12-01", totalMeals: 30 },
        { memberId: "b", date: "2026-12-01", totalMeals: 30 },
      ],
      deposits: [
        { memberId: "a", amountPaisa: 200000, status: "verified" },
        { memberId: "b", amountPaisa: 200000, status: "verified" },
      ],
      expenses: [{ category: "bazaar", source: "baki", amountPaisa: 260000 }],
      bakiPayments: [
        { paidFrom: "shared", amountPaisa: 100000 },
        { paidFrom: "personal", paidByMemberId: "a", amountPaisa: 60000 },
      ],
    });
    expect(ledger.bakiDuePaisa).toBe(100000);
    expect(ledger.members.find((m) => m.memberId === "a")!.personalPaidPaisa).toBe(60000);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
  });

  it("opening balances carry-forward (+৳500 / -৳300) reconcile", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b", "c"],
      openingBalances: [
        { memberId: "a", amountPaisa: 50000 },
        { memberId: "b", amountPaisa: -30000 },
      ],
      meals: ["a", "b", "c"].map((memberId) => ({
        memberId,
        date: "2026-12-01",
        totalMeals: 10,
      })),
      expenses: [{ category: "bazaar", source: "shared", amountPaisa: 90000 }],
      deposits: ["a", "b", "c"].map((memberId) => ({
        memberId,
        amountPaisa: 50000,
        status: "verified" as const,
      })),
    });
    expect(ledger.openingFundPaisa).toBe(20000);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
  });

  it("custom bill split: 3 of 5 members only", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b", "c", "d", "e"],
      bills: [
        { amountPaisa: 90000, paidByMemberId: null, splitAmongMemberIds: ["a", "b", "c"] },
      ],
      deposits: [{ memberId: "a", amountPaisa: 90000, status: "verified" }],
    });
    const share = (id: string) =>
      ledger.members.find((m) => m.memberId === id)!.utilitySharePaisa;
    expect([share("a"), share("b"), share("c")]).toEqual([30000, 30000, 30000]);
    expect([share("d"), share("e")]).toEqual([0, 0]);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
  });

  it("pending deposits excluded from balance/cash, reported separately", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b"],
      deposits: [
        { memberId: "a", amountPaisa: 100000, status: "verified" },
        { memberId: "b", amountPaisa: 70000, status: "pending" },
        { memberId: "b", amountPaisa: 5000, status: "rejected" },
      ],
    });
    expect(ledger.totalDepositsPaisa).toBe(100000);
    expect(ledger.pendingDepositsPaisa).toBe(70000);
    expect(ledger.cashInHandPaisa).toBe(100000);
    const b = ledger.members.find((m) => m.memberId === "b")!;
    expect(b.depositPaisa).toBe(0);
    expect(b.pendingDepositPaisa).toBe(70000);
    expect(b.balancePaisa).toBe(0);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
  });

  it("edge: 0 meals with bazaar cost -> no NaN/Infinity", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b"],
      expenses: [{ category: "bazaar", source: "shared", amountPaisa: 50000 }],
      deposits: [{ memberId: "a", amountPaisa: 50000, status: "verified" }],
    });
    expect(ledger.mealRatePaisa).toBe(0);
    expect(Number.isFinite(ledger.mealRatePaisa)).toBe(true);
    expect(ledger.members.every((m) => Number.isFinite(m.balancePaisa))).toBe(true);
  });

  it("edge: 0 members and 0 expenses do not crash", () => {
    const empty = calculateMonthLedger({ members: [] });
    expect(empty.members).toEqual([]);
    expect(empty.totalMeals).toBe(0);
    expect(empty.reconciliationDeltaPaisa).toBe(0);

    const noExpenses = calculateMonthLedger({
      members: ["a"],
      deposits: [{ memberId: "a", amountPaisa: 10000, status: "verified" }],
    });
    expect(noExpenses.members[0]!.balancePaisa).toBe(10000);
    expect(noExpenses.reconciliationDeltaPaisa).toBe(0);
  });

  it("left member with meals/activity is never dropped", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b"], // snapshot after "lefty" left
      meals: [
        { memberId: "a", date: "2026-12-01", totalMeals: 30 },
        { memberId: "b", date: "2026-12-01", totalMeals: 30 },
        { memberId: "lefty", date: "2026-12-01", breakfast: 1, lunch: 1, dinner: 1 },
      ],
      expenses: [{ category: "bazaar", source: "shared", amountPaisa: 63000 }],
      deposits: [
        { memberId: "a", amountPaisa: 40000, status: "verified" },
        { memberId: "b", amountPaisa: 40000, status: "verified" },
      ],
    });
    const lefty = ledger.members.find((m) => m.memberId === "lefty")!;
    expect(lefty).toBeDefined();
    expect(lefty.inSnapshot).toBe(false);
    expect(lefty.meals).toBe(3);
    expect(lefty.foodCostPaisa).toBe(3000);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
    expect(ledger.dailyMeals).toEqual([{ date: "2026-12-01", totalMeals: 63 }]);
  });

  it("dailyMeals sorted ascending, fractional meals rounded cleanly", () => {
    const ledger = calculateMonthLedger({
      members: ["a"],
      meals: [
        { memberId: "a", date: "2026-12-03", totalMeals: 1.5 },
        { memberId: "a", date: "2026-12-01", totalMeals: 0.1 },
        { memberId: "a", date: "2026-12-01", totalMeals: 0.2 },
      ],
    });
    expect(ledger.dailyMeals).toEqual([
      { date: "2026-12-01", totalMeals: 0.3 },
      { date: "2026-12-03", totalMeals: 1.5 },
    ]);
    expect(ledger.totalMeals).toBe(1.8);
  });
});

describe("settlement", () => {
  const scenario = () =>
    calculateMonthLedger({
      members: ["a", "b", "c", "d", "e"],
      memberNames: { a: "Arif", b: "Babul", c: "Chayan", d: "Dipu", e: "Emon" },
      meals: ["a", "b", "c", "d", "e"].map((memberId, i) => ({
        memberId,
        date: "2026-12-01",
        totalMeals: 50 - i * 4,
      })),
      deposits: [
        { memberId: "a", amountPaisa: 400000, status: "verified" },
        { memberId: "b", amountPaisa: 100000, status: "verified" },
        { memberId: "c", amountPaisa: 250000, status: "verified" },
      ],
      expenses: [
        { category: "bazaar", source: "shared", amountPaisa: 700000 },
        { category: "bazaar", source: "baki", amountPaisa: 150000 },
        { category: "other", source: "personal", paidByMemberId: "e", amountPaisa: 40000 },
      ],
      bills: [{ amountPaisa: 100000, paidByMemberId: null }],
    });

  it("fund settlement lists member<->fund and fund->shop", () => {
    const ledger = scenario();
    const transfers = calculateFundSettlement(ledger);
    expect(
      transfers.some(
        (t) => t.fromId === MESS_FUND_ID && t.toId === BAKI_SHOP_ID && t.amountPaisa === 150000,
      ),
    ).toBe(true);
    for (const m of ledger.members) {
      if (m.balancePaisa === 0) continue;
      expect(
        transfers.some(
          (t) =>
            (t.fromId === m.memberId || t.toId === m.memberId) &&
            t.amountPaisa === Math.abs(m.balancePaisa),
        ),
      ).toBe(true);
    }
  });

  it("min-cash-flow cancels every balance to 0 in <= N-1 transfers", () => {
    const ledger = scenario();
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
    const transfers = calculateMinCashFlowSettlement(ledger);

    const balances = new Map<string, number>();
    for (const m of ledger.members) {
      if (m.balancePaisa !== 0) balances.set(m.memberId, m.balancePaisa);
    }
    if (ledger.cashInHandPaisa !== 0) balances.set(MESS_FUND_ID, -ledger.cashInHandPaisa);
    if (ledger.bakiDuePaisa !== 0) balances.set(BAKI_SHOP_ID, ledger.bakiDuePaisa);

    const net = new Map<string, number>();
    for (const t of transfers) {
      expect(t.amountPaisa).toBeGreaterThan(0);
      net.set(t.fromId, (net.get(t.fromId) ?? 0) - t.amountPaisa);
      net.set(t.toId, (net.get(t.toId) ?? 0) + t.amountPaisa);
    }
    for (const [id, balance] of balances) {
      expect(net.get(id) ?? 0).toBe(balance);
    }
    expect(transfers.length).toBeLessThanOrEqual(balances.size - 1);
  });

  it("min-cash-flow with negative cash (fund is creditor) still cancels", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b"],
      meals: [
        { memberId: "a", date: "2026-12-01", totalMeals: 10 },
        { memberId: "b", date: "2026-12-01", totalMeals: 10 },
      ],
      expenses: [{ category: "bazaar", source: "shared", amountPaisa: 100000 }],
    });
    expect(ledger.cashInHandPaisa).toBe(-100000);
    const transfers = calculateMinCashFlowSettlement(ledger);
    const net = new Map<string, number>();
    for (const t of transfers) {
      net.set(t.fromId, (net.get(t.fromId) ?? 0) - t.amountPaisa);
      net.set(t.toId, (net.get(t.toId) ?? 0) + t.amountPaisa);
    }
    expect(net.get("a")).toBe(-50000);
    expect(net.get("b")).toBe(-50000);
    expect(net.get(MESS_FUND_ID)).toBe(100000);
    expect(transfers.length).toBeLessThanOrEqual(2);
  });
});

describe("quarter meals (Task 35)", () => {
  it("0.25 / 0.75 meals reconcile with 0 paisa delta", () => {
    const ledger = calculateMonthLedger({
      members: ["a", "b", "c"],
      meals: [
        { memberId: "a", date: "2026-12-01", totalMeals: 0.25 },
        { memberId: "b", date: "2026-12-01", totalMeals: 0.75 },
        { memberId: "c", date: "2026-12-01", totalMeals: 1.25 },
      ],
      expenses: [{ category: "bazaar", source: "shared", amountPaisa: 10001 }],
      deposits: ["a", "b", "c"].map((memberId) => ({
        memberId, amountPaisa: 10000, status: "verified" as const,
      })),
    });
    expect(ledger.totalMeals).toBe(2.25);
    expect(ledger.members.reduce((s, m) => s + m.foodCostPaisa, 0))
      .toBe(ledger.foodCostPaisa);
    expect(ledger.reconciliationDeltaPaisa).toBe(0);
  });
});
