import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  connectDB: vi.fn(async () => {}),
  withMongoTransaction: vi.fn(async (fn: (s: unknown) => unknown) => fn({})),
}));

/* ---------------- fake in-memory stores ---------------- */

const oid = () => new mongoose.Types.ObjectId();
const messId = oid();
const otherMessId = oid();
const monthId = oid();
const userId = oid();
const myMembershipId = oid();
const member2Id = oid();
const outsiderId = oid();
const expenseId = oid();
const otherExpenseId = oid();
const billId = oid();

type Doc = Record<string, unknown> & { save: () => Promise<void> };
let members: Doc[] = [];
let expenses: Doc[] = [];
let bills: Doc[] = [];
let flags: Doc[] = [];
let duties: Doc[] = [];
let currentRole = "manager";
let monthExists = true;

function matches(filter: Record<string, unknown>, doc: Doc): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    if (
      cond !== null &&
      typeof cond === "object" &&
      "$in" in (cond as Record<string, unknown>)
    ) {
      const list = (cond as { $in: unknown[] }).$in.map(String);
      return list.includes(String(doc[key]));
    }
    return String(doc[key]) === String(cond);
  });
}

function q<T>(value: T) {
  const self = {
    session: () => self,
    select: () => self,
    lean: () => self,
    sort: (spec: Record<string, number>) => {
      if (Array.isArray(value)) {
        const entries = Object.entries(spec);
        (value as Doc[]).sort((a, b) => {
          for (const [key, dir] of entries) {
            const av = a[key] instanceof Date ? a[key].getTime() : a[key];
            const bv = b[key] instanceof Date ? b[key].getTime() : b[key];
            if (av! < bv!) return -dir;
            if (av! > bv!) return dir;
          }
          return 0;
        });
      }
      return self;
    },
    then: (resolve: (v: T) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(value).then(resolve, reject),
  };
  return self;
}

function makeModel(store: () => Doc[]) {
  return {
    find: (filter: Record<string, unknown>) =>
      q(store().filter((d) => matches(filter, d))),
    findOne: (filter: Record<string, unknown>) =>
      q(store().find((d) => matches(filter, d)) ?? null),
    countDocuments: (filter: Record<string, unknown>) =>
      q(store().filter((d) => matches(filter, d)).length),
    create: async (docs: Record<string, unknown>[]) => {
      const created = docs.map((d) => {
        const doc: Doc = {
          _id: oid(),
          createdAt: new Date(),
          ...d,
          save: async () => {},
        };
        store().push(doc);
        return doc;
      });
      return created;
    },
    deleteOne: (filter: Record<string, unknown>) => {
      const list = store();
      const idx = list.findIndex((d) => matches(filter, d));
      if (idx >= 0) list.splice(idx, 1);
      return q({ deletedCount: idx >= 0 ? 1 : 0 });
    },
  };
}

vi.mock("@/lib/rbac", () => ({
  requireMessAccess: vi.fn(
    async (_messId: string, allowedRoles?: string[]) => {
      if (allowedRoles?.length && !allowedRoles.includes(currentRole)) {
        throw new AppError(403, "INSUFFICIENT_ROLE", "অনুমতি নেই");
      }
      return {
        user: { _id: userId },
        membership: {
          _id: myMembershipId,
          role: currentRole,
          displayName: "আমি",
        },
      };
    },
  ),
  getOrCreateMonth: vi.fn(async (_messId: string, monthKey: string) => ({
    _id: monthId,
    monthKey,
    status: "open",
  })),
  assertMonthOpen: (m: { status: string }) => {
    if (m.status === "locked") throw new AppError(409, "MONTH_LOCKED", "লক");
  },
}));
const writeAuditLog = vi.fn(async () => ({}));
vi.mock("@/lib/audit", () => ({
  writeAuditLog: (...a: unknown[]) => writeAuditLog(...(a as [])),
}));
vi.mock("@/models/Expense", () => ({ Expense: makeModel(() => expenses) }));
vi.mock("@/models/Bill", () => ({ Bill: makeModel(() => bills) }));
vi.mock("@/models/EntryFlag", () => ({ EntryFlag: makeModel(() => flags) }));
vi.mock("@/models/BazaarDuty", () => ({
  BazaarDuty: makeModel(() => duties),
}));
vi.mock("@/models/MessMembership", () => ({
  MessMembership: makeModel(() => members),
}));
vi.mock("@/models/Month", () => ({
  Month: {
    findOne: () =>
      q(
        monthExists
          ? {
              _id: monthId,
              messId,
              monthKey: "2026-12",
              status: "open",
              memberIds: [],
            }
          : null,
      ),
  },
}));

import { GET as flagsGET, POST as flagsPOST } from "@/app/api/messes/[messId]/months/[monthKey]/flags/route";
import { PATCH as flagPATCH } from "@/app/api/messes/[messId]/months/[monthKey]/flags/[flagId]/route";
import { GET as dutiesGET, POST as dutiesPOST } from "@/app/api/messes/[messId]/months/[monthKey]/duties/route";
import {
  DELETE as dutyDELETE,
  PATCH as dutyPATCH,
} from "@/app/api/messes/[messId]/months/[monthKey]/duties/[dutyId]/route";
import { POST as expensesPOST } from "@/app/api/messes/[messId]/months/[monthKey]/expenses/route";
import { POST as billsPOST } from "@/app/api/messes/[messId]/months/[monthKey]/bills/route";
import { serializeBill, serializeExpense } from "@/lib/mess-serialize";
import { createBillSchema } from "@/lib/validators/bill-deposit";
import { createExpenseSchema } from "@/lib/validators/expense";
import {
  RECEIPT_IMAGE_MAX_LENGTH,
  receiptImageSchema,
} from "@/lib/validators/transparency";

const monthCtx = {
  params: Promise.resolve({ messId: messId.toString(), monthKey: "2026-12" }),
};
function req(body: unknown, method = "POST") {
  return new Request("http://localhost/x", {
    method,
    headers: { "content-type": "application/json" },
    ...(method === "GET" || method === "HEAD"
      ? {}
      : { body: JSON.stringify(body) }),
  });
}
const DATA_URL = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD";

beforeEach(() => {
  vi.clearAllMocks();
  currentRole = "manager";
  monthExists = true;
  const save = async () => {};
  members = [
    { _id: myMembershipId, messId, displayName: "আমি", role: "manager", status: "active", joinedAt: new Date(1), save },
    { _id: member2Id, messId, displayName: "রহিম", role: "member", status: "active", joinedAt: new Date(2), save },
    { _id: outsiderId, messId: otherMessId, displayName: "বাইরের", role: "member", status: "active", joinedAt: new Date(3), save },
  ];
  expenses = [
    { _id: expenseId, messId, monthId, date: "2026-12-02", desc: "বাজার", category: "bazaar", source: "shared", paidByMemberId: null, amountPaisa: 50000, bakiPaidPaisa: 0, receiptImage: null, isDeleted: false, createdBy: userId, save },
    { _id: otherExpenseId, messId: otherMessId, monthId, date: "2026-12-02", desc: "অন্য মেস", category: "bazaar", source: "shared", paidByMemberId: null, amountPaisa: 10000, bakiPaidPaisa: 0, receiptImage: null, isDeleted: false, createdBy: userId, save },
  ];
  bills = [
    { _id: billId, messId, monthId, date: "2026-12-01", name: "বিদ্যুৎ বিল", amountPaisa: 80000, paidByMemberId: null, splitAmongMemberIds: [], isPaid: false, paidAt: null, receiptImage: null, isDeleted: false, createdBy: userId, save },
  ];
  flags = [];
  duties = [];
});

/* ---------------- receipt image ---------------- */

describe("receiptImage validation", () => {
  it("accepts jpeg/webp/png data URLs, null and omission", () => {
    expect(receiptImageSchema.parse(DATA_URL)).toBe(DATA_URL);
    expect(receiptImageSchema.parse("data:image/webp;base64,UklGRg==")).toBeTruthy();
    expect(receiptImageSchema.parse("data:image/png;base64,iVBORw0KGgo=")).toBeTruthy();
    expect(receiptImageSchema.parse(null)).toBeNull();
    expect(receiptImageSchema.parse(undefined)).toBeUndefined();
  });

  it("rejects other types, remote URLs and oversize payloads", () => {
    expect(() => receiptImageSchema.parse("data:image/gif;base64,R0lGOD")).toThrow();
    expect(() => receiptImageSchema.parse("data:image/svg+xml;base64,PHN2Zz4=")).toThrow();
    expect(() => receiptImageSchema.parse("https://example.com/r.jpg")).toThrow();
    const big = `data:image/jpeg;base64,${"A".repeat(RECEIPT_IMAGE_MAX_LENGTH)}`;
    expect(() => receiptImageSchema.parse(big)).toThrow();
  });

  it("flows through expense and bill schemas", () => {
    const expense = createExpenseSchema.parse({
      date: "2026-12-02", desc: "বাজার", category: "bazaar",
      source: "shared", amountTaka: 500, receiptImage: DATA_URL,
    });
    expect(expense.receiptImage).toBe(DATA_URL);
    const bill = createBillSchema.parse({
      date: "2026-12-01", name: "বিদ্যুৎ বিল", amountTaka: 800,
      receiptImage: null,
    });
    expect(bill.receiptImage).toBeNull();
  });

  it("audit serialization replaces the data URL with hasReceipt", () => {
    const e = { ...expenses[0], receiptImage: DATA_URL } as never;
    const normal = serializeExpense(e);
    expect(normal.receiptImage).toBe(DATA_URL);
    expect(normal.hasReceipt).toBe(true);
    const audit = serializeExpense(e, { forAudit: true });
    expect(audit.hasReceipt).toBe(true);
    expect("receiptImage" in audit).toBe(false);
    expect(JSON.stringify(audit)).not.toContain("data:image");

    const b = { ...bills[0], receiptImage: DATA_URL } as never;
    const billAudit = serializeBill(b, { forAudit: true });
    expect(billAudit.hasReceipt).toBe(true);
    expect(JSON.stringify(billAudit)).not.toContain("data:image");
  });

  it("expense/bill create store receipt but audit payload stays clean", async () => {
    const res = await expensesPOST(
      req({
        date: "2026-12-03", desc: "মাছ বাজার", category: "bazaar",
        source: "shared", amountTaka: 650, receiptImage: DATA_URL,
      }),
      monthCtx,
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.expense.receiptImage).toBe(DATA_URL);
    expect(data.expense.hasReceipt).toBe(true);

    const res2 = await billsPOST(
      req({
        date: "2026-12-03", name: "গ্যাস বিল", amountTaka: 900,
        receiptImage: DATA_URL,
      }),
      monthCtx,
    );
    expect(res2.status).toBe(201);
    expect((await res2.json()).bill.receiptImage).toBe(DATA_URL);

    const auditJson = JSON.stringify(writeAuditLog.mock.calls);
    expect(auditJson).not.toContain("data:image");
    expect(auditJson).toContain('"hasReceipt":true');
  });

  it("rejects a gif receipt at the route", async () => {
    const res = await expensesPOST(
      req({
        date: "2026-12-03", desc: "মাছ বাজার", category: "bazaar",
        source: "shared", amountTaka: 650,
        receiptImage: "data:image/gif;base64,R0lGOD",
      }),
      monthCtx,
    );
    expect(res.status).toBe(400);
  });
});

/* ---------------- entry flags ---------------- */

describe("entry flags", () => {
  it("any member raises, tenant isolation, manager resolves", async () => {
    currentRole = "member";
    const res = await flagsPOST(
      req({
        entityType: "expense",
        entityId: expenseId.toString(),
        note: "এই বাজারের রসিদটা দেখতে চাই",
      }),
      monthCtx,
    );
    expect(res.status).toBe(201);
    const { flag } = await res.json();
    expect(flag.status).toBe("open");
    expect(flag.raisedByMemberId).toBe(myMembershipId.toString());
    expect(flag.raisedByName).toBe("আমি");
    expect(JSON.stringify(writeAuditLog.mock.calls)).toContain(
      "ENTRY_FLAG_CREATED",
    );

    // Entity from another mess must not be flaggable here.
    const cross = await flagsPOST(
      req({
        entityType: "expense",
        entityId: otherExpenseId.toString(),
        note: "অন্য মেসের এন্ট্রি",
      }),
      monthCtx,
    );
    expect(cross.status).toBe(404);

    // Bill entities work too; deleted/short notes rejected.
    const billFlag = await flagsPOST(
      req({ entityType: "bill", entityId: billId.toString(), note: "বিলটা বেশি মনে হচ্ছে" }),
      monthCtx,
    );
    expect(billFlag.status).toBe(201);
    const short = await flagsPOST(
      req({ entityType: "bill", entityId: billId.toString(), note: "না" }),
      monthCtx,
    );
    expect(short.status).toBe(400);

    const list = await (await flagsGET(req({}, "GET"), monthCtx)).json();
    expect(list.flags).toHaveLength(2);
    expect(list.myRole).toBe("member");
    expect(list.myMembershipId).toBe(myMembershipId.toString());
    expect(list.flags[0].raisedByName).toBe("আমি");

    // Member cannot resolve; manager can.
    const flagCtx = {
      params: Promise.resolve({
        messId: messId.toString(),
        monthKey: "2026-12",
        flagId: flag.id,
      }),
    };
    const denied = await flagPATCH(req({ resolutionNote: "ঠিক আছে" }, "PATCH"), flagCtx);
    expect(denied.status).toBe(403);

    currentRole = "co_manager";
    const resolved = await flagPATCH(
      req({ resolutionNote: "রসিদ যোগ করা হয়েছে" }, "PATCH"),
      flagCtx,
    );
    expect(resolved.status).toBe(200);
    const resolvedFlag = (await resolved.json()).flag;
    expect(resolvedFlag.status).toBe("resolved");
    expect(resolvedFlag.resolutionNote).toBe("রসিদ যোগ করা হয়েছে");
    expect(resolvedFlag.resolvedAt).toBeTruthy();
    expect(JSON.stringify(writeAuditLog.mock.calls)).toContain(
      "ENTRY_FLAG_RESOLVED",
    );
  });

  it("missing month: GET empty, POST 404", async () => {
    monthExists = false;
    const list = await (await flagsGET(req({}, "GET"), monthCtx)).json();
    expect(list.flags).toEqual([]);
    const res = await flagsPOST(
      req({ entityType: "expense", entityId: expenseId.toString(), note: "প্রশ্ন আছে এখানে" }),
      monthCtx,
    );
    expect(res.status).toBe(404);
  });
});

/* ---------------- bazaar duties ---------------- */

describe("bazaar duties", () => {
  it("creates single + bulk, validates, updates status, deletes", async () => {
    const single = await dutiesPOST(
      req({ date: "2026-12-05", assignedMemberId: member2Id.toString() }),
      monthCtx,
    );
    expect(single.status).toBe(201);
    const singleData = await single.json();
    expect(singleData.duties).toHaveLength(1);
    expect(singleData.duty.assignedName).toBe("রহিম");
    expect(singleData.duty.status).toBe("scheduled");

    const bulk = await dutiesPOST(
      req({
        assignments: [
          { date: "2026-12-06", assignedMemberId: myMembershipId.toString() },
          { date: "2026-12-07", assignedMemberId: member2Id.toString(), note: "মাছ কিনতে হবে" },
        ],
      }),
      monthCtx,
    );
    expect(bulk.status).toBe(201);
    expect((await bulk.json()).duties).toHaveLength(2);
    expect(JSON.stringify(writeAuditLog.mock.calls)).toContain(
      "BAZAAR_DUTY_CREATED",
    );

    // Date outside month and outsider member are rejected.
    const badDate = await dutiesPOST(
      req({ date: "2027-01-01", assignedMemberId: member2Id.toString() }),
      monthCtx,
    );
    expect(badDate.status).toBe(400);
    const outsider = await dutiesPOST(
      req({ date: "2026-12-08", assignedMemberId: outsiderId.toString() }),
      monthCtx,
    );
    expect(outsider.status).toBe(400);

    // Plain member cannot create.
    currentRole = "member";
    const denied = await dutiesPOST(
      req({ date: "2026-12-09", assignedMemberId: member2Id.toString() }),
      monthCtx,
    );
    expect(denied.status).toBe(403);
    currentRole = "manager";

    const list = await (await dutiesGET(req({}, "GET"), monthCtx)).json();
    expect(list.duties).toHaveLength(3);
    expect(list.members).toHaveLength(2);
    expect(list.myRole).toBe("manager");
    expect(list.monthStatus).toBe("open");
    expect(list.duties[0].assignedName).toBe("রহিম");

    const dutyCtx = {
      params: Promise.resolve({
        messId: messId.toString(),
        monthKey: "2026-12",
        dutyId: singleData.duty.id,
      }),
    };
    const updated = await dutyPATCH(req({ status: "completed" }, "PATCH"), dutyCtx);
    expect(updated.status).toBe(200);
    expect((await updated.json()).duty.status).toBe("completed");
    expect(JSON.stringify(writeAuditLog.mock.calls)).toContain(
      "BAZAAR_DUTY_UPDATED",
    );

    const removed = await dutyDELETE(req({}, "DELETE"), dutyCtx);
    expect(removed.status).toBe(200);
    expect(JSON.stringify(writeAuditLog.mock.calls)).toContain(
      "BAZAAR_DUTY_DELETED",
    );
    const after = await (await dutiesGET(req({}, "GET"), monthCtx)).json();
    expect(after.duties).toHaveLength(2);
  });

  it("bulk via {duties:[...]} also works", async () => {
    const res = await dutiesPOST(
      req({
        duties: [
          { date: "2026-12-10", assignedMemberId: member2Id.toString() },
        ],
      }),
      monthCtx,
    );
    expect(res.status).toBe(201);
    expect((await res.json()).duties).toHaveLength(1);
  });
});
