import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  connectDB: vi.fn(async () => {}),
  withMongoTransaction: vi.fn(async (fn: (s: unknown) => unknown) => fn({})),
}));

const billId = new mongoose.Types.ObjectId();
type FakeBill = Record<string, unknown> & { save: () => Promise<void> };
let bill: FakeBill;
let monthStatus = "open";
let settledKeys: string[] = [];

function q<T>(value: T) {
  const self = {
    session: () => self,
    then: (resolve: (v: T) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(value).then(resolve, reject),
  };
  return self;
}

vi.mock("@/lib/rbac", () => ({
  requireMessAccess: vi.fn(async () => ({
    user: { _id: new mongoose.Types.ObjectId() },
    membership: { _id: new mongoose.Types.ObjectId(), role: "manager" },
  })),
  getOrCreateMonth: vi.fn(async (_messId: string, monthKey: string) => ({
    _id: new mongoose.Types.ObjectId(),
    monthKey,
    status: monthStatus,
    settledTransferKeys: settledKeys,
  })),
  assertMonthOpen: (m: { status: string }) => {
    if (m.status === "locked") {
      throw new AppError(409, "MONTH_LOCKED", "লক");
    }
  },
}));
const writeAuditLog = vi.fn(async () => ({}));
vi.mock("@/lib/audit", () => ({
  writeAuditLog: (...a: unknown[]) => writeAuditLog(...(a as [])),
}));
vi.mock("@/models/Bill", () => ({
  Bill: { findOne: () => q(bill) },
}));
vi.mock("@/models/MessMembership", () => ({
  MessMembership: { countDocuments: () => q(0), find: () => q([]) },
}));
vi.mock("@/models/Month", () => ({
  Month: {
    findOne: () => q(null),
    findOneAndUpdate: (
      _filter: unknown,
      update: Record<string, Record<string, string>>,
    ) => {
      if (update.$addToSet) {
        const k = update.$addToSet.settledTransferKeys!;
        if (!settledKeys.includes(k)) settledKeys.push(k);
      }
      if (update.$pull) {
        settledKeys = settledKeys.filter(
          (k) => k !== update.$pull!.settledTransferKeys,
        );
      }
      return q({ settledTransferKeys: [...settledKeys] });
    },
  },
}));

import { PATCH as billPATCH } from "@/app/api/messes/[messId]/months/[monthKey]/bills/[billId]/route";
import { PATCH as settlementPATCH } from "@/app/api/messes/[messId]/months/[monthKey]/settlement-checks/route";

const messId = new mongoose.Types.ObjectId().toString();
function req(body: unknown) {
  return new Request("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  monthStatus = "open";
  settledKeys = [];
  bill = {
    _id: billId,
    date: "2026-12-01",
    name: "বাসা ভাড়া",
    amountPaisa: 1200000,
    paidByMemberId: null,
    splitAmongMemberIds: [],
    isPaid: false,
    paidAt: null,
    createdBy: new mongoose.Types.ObjectId(),
    save: async () => {},
  };
});

describe("bill isPaid toggle", () => {
  const ctx = {
    params: Promise.resolve({
      messId,
      monthKey: "2026-12",
      billId: billId.toString(),
    }),
  };
  it("marks paid with paidAt, then unmarks clearing paidAt", async () => {
    const res = await billPATCH(req({ isPaid: true }), ctx);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.bill.isPaid).toBe(true);
    expect(data.bill.paidAt).toBeTruthy();
    expect(writeAuditLog).toHaveBeenCalled();

    const res2 = await billPATCH(req({ isPaid: false }), ctx);
    const data2 = await res2.json();
    expect(data2.bill.isPaid).toBe(false);
    expect(data2.bill.paidAt).toBeNull();
  });

  it("blocked on locked month", async () => {
    monthStatus = "locked";
    const res = await billPATCH(req({ isPaid: true }), ctx);
    expect(res.status).toBe(409);
  });
});

describe("settlement-checks", () => {
  const ctx = { params: Promise.resolve({ messId, monthKey: "2026-12" }) };
  it("adds and removes keys atomically, works on locked month", async () => {
    monthStatus = "locked";
    const key = "fund:member1->MESS_FUND:50000";
    const res = await settlementPATCH(
      req({ transferKey: key, settled: true }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).settledTransferKeys).toEqual([key]);
    // idempotent add
    const res2 = await settlementPATCH(
      req({ transferKey: key, settled: true }),
      ctx,
    );
    expect((await res2.json()).settledTransferKeys).toEqual([key]);
    const res3 = await settlementPATCH(
      req({ transferKey: key, settled: false }),
      ctx,
    );
    expect((await res3.json()).settledTransferKeys).toEqual([]);
    expect(writeAuditLog).toHaveBeenCalled();
  });

  it("validates transferKey length", async () => {
    const res = await settlementPATCH(
      req({ transferKey: "x", settled: true }),
      ctx,
    );
    expect(res.status).toBe(400);
  });
});
