import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  connectDB: vi.fn(async () => {}),
  withMongoTransaction: vi.fn(async (fn: (s: unknown) => unknown) => fn({})),
}));

type FakeMonth = {
  _id: string;
  monthKey: string;
  status: string;
  openingBalances: Array<{ memberId: unknown; amountPaisa: number }>;
  carryForwardSourceMonthKey: string | null;
  closedAt: Date | null;
  closedBy: unknown;
  version: number;
  save: () => Promise<void>;
};
const months = new Map<string, FakeMonth>();
function makeMonth(monthKey: string, patch: Partial<FakeMonth> = {}): FakeMonth {
  const m: FakeMonth = {
    _id: `id-${monthKey}`,
    monthKey,
    status: "open",
    openingBalances: [],
    carryForwardSourceMonthKey: null,
    closedAt: null,
    closedBy: null,
    version: 1,
    save: async () => {},
    ...patch,
  };
  months.set(monthKey, m);
  return m;
}
function q<T>(value: T) {
  const self = {
    session: () => self,
    then: (resolve: (v: T) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(value).then(resolve, reject),
  };
  return self;
}

const memberId = new mongoose.Types.ObjectId().toString();
let ledger: Record<string, unknown>;
function setLedger(balancePaisa: number) {
  ledger = {
    pendingDepositsPaisa: 0,
    bakiDuePaisa: 0,
    foodCostPaisa: 10000,
    totalMeals: 10,
    reconciliationDeltaPaisa: 0,
    mealRatePaisa: 1000,
    cashInHandPaisa: balancePaisa,
    totalDepositsPaisa: 20000,
    members: [{ memberId, balancePaisa }],
  };
}

vi.mock("@/lib/rbac", () => ({
  requireMessAccess: vi.fn(async () => ({
    user: { _id: new mongoose.Types.ObjectId() },
  })),
  getOrCreateMonth: vi.fn(async (_messId: string, monthKey: string) =>
    months.get(monthKey) ?? makeMonth(monthKey),
  ),
}));
const writeAuditLog = vi.fn(async () => ({}));
vi.mock("@/lib/audit", () => ({
  writeAuditLog: (...a: unknown[]) => writeAuditLog(...(a as [])),
}));
vi.mock("@/services/month-summary.service", () => ({
  getMonthSummary: vi.fn(async () => ({ ledger })),
}));
vi.mock("@/models/Month", () => ({
  Month: {
    findOne: (filter: { monthKey: string }) =>
      q(months.get(filter.monthKey) ?? null),
  },
}));

import { POST as closePOST } from "@/app/api/messes/[messId]/months/[monthKey]/close/route";
import { POST as reopenPOST } from "@/app/api/messes/[messId]/months/[monthKey]/reopen/route";

const messId = new mongoose.Types.ObjectId().toString();
function req(body: unknown) {
  return new Request("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const ctx = (monthKey: string) => ({
  params: Promise.resolve({ messId, monthKey }),
});

beforeEach(() => {
  months.clear();
  vi.clearAllMocks();
  setLedger(50000);
});

describe("close route carry-forward", () => {
  it("sets openingBalances and carryForwardSourceMonthKey", async () => {
    const res = await closePOST(
      req({ carryForward: true, acknowledgeBaki: false }),
      ctx("2026-12"),
    );
    expect(res.status).toBe(200);
    const next = months.get("2027-01")!;
    expect(next.carryForwardSourceMonthKey).toBe("2026-12");
    expect(next.openingBalances).toHaveLength(1);
    expect(next.openingBalances[0]!.amountPaisa).toBe(50000);
    expect(months.get("2026-12")!.status).toBe("locked");
  });

  it("re-close refreshes balances; carryForward:false clears them", async () => {
    await closePOST(req({ carryForward: true }), ctx("2026-12"));
    // reopen then re-close with updated balance
    await reopenPOST(req({ reason: "ভুল এন্ট্রি ঠিক করা" }), ctx("2026-12"));
    setLedger(70000);
    await closePOST(req({ carryForward: true }), ctx("2026-12"));
    expect(months.get("2027-01")!.openingBalances[0]!.amountPaisa).toBe(70000);
    // reopen + re-close without carry-forward leaves next empty
    await reopenPOST(req({ reason: "আবার ঠিক করা হলো" }), ctx("2026-12"));
    // simulate stale carry-forward surviving (source still set)
    const next = months.get("2027-01")!;
    next.openingBalances = [{ memberId, amountPaisa: 70000 }];
    next.carryForwardSourceMonthKey = "2026-12";
    const res = await closePOST(req({ carryForward: false }), ctx("2026-12"));
    expect(res.status).toBe(200);
    expect(next.openingBalances).toEqual([]);
    expect(next.carryForwardSourceMonthKey).toBeNull();
  });

  it("blocks close on reconciliation mismatch", async () => {
    ledger = { ...ledger, reconciliationDeltaPaisa: 5 };
    const res = await closePOST(req({ carryForward: true }), ctx("2026-12"));
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({
      error: { code: "RECONCILIATION_MISMATCH" },
    });
  });
});

describe("reopen route carry-forward", () => {
  it("blocks when next month locked", async () => {
    makeMonth("2026-12", { status: "locked" });
    makeMonth("2027-01", {
      status: "locked",
      carryForwardSourceMonthKey: "2026-12",
      openingBalances: [{ memberId, amountPaisa: 50000 }],
    });
    const res = await reopenPOST(
      req({ reason: "ভুল এন্ট্রি ঠিক করা" }),
      ctx("2026-12"),
    );
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toMatchObject({
      error: { code: "NEXT_MONTH_LOCKED" },
    });
    expect(months.get("2026-12")!.status).toBe("locked");
  });

  it("clears next month carry-forward when open (incl. legacy fallback)", async () => {
    makeMonth("2026-12", { status: "locked" });
    const next = makeMonth("2027-01", {
      carryForwardSourceMonthKey: "2026-12",
      openingBalances: [{ memberId, amountPaisa: 50000 }],
    });
    const res = await reopenPOST(
      req({ reason: "ভুল এন্ট্রি ঠিক করা" }),
      ctx("2026-12"),
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      reopenedMonthKey: "2026-12",
      clearedNextMonthCarryForward: true,
    });
    expect(next.openingBalances).toEqual([]);
    expect(next.carryForwardSourceMonthKey).toBeNull();

    // legacy: source null but balances present
    months.get("2026-12")!.status = "locked";
    next.openingBalances = [{ memberId, amountPaisa: 12345 }];
    next.carryForwardSourceMonthKey = null;
    const res2 = await reopenPOST(
      req({ reason: "আবার ঠিক করা হলো" }),
      ctx("2026-12"),
    );
    expect(res2.status).toBe(200);
    expect(next.openingBalances).toEqual([]);
  });
});
