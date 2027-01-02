import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => {}) }));
vi.mock("@/lib/admin", () => ({
  requireSuperAdmin: vi.fn(async () => ({ email: "admin@example.com" })),
}));
const getCurrentUser = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentUser: (...a: unknown[]) => getCurrentUser(...a),
}));
const subscriptionFind = vi.fn();
vi.mock("@/models/Subscription", () => ({
  Subscription: { find: (...a: unknown[]) => subscriptionFind(...a) },
}));
vi.mock("@/models/Mess", () => ({ Mess: { findOne: (...a: unknown[]) => messFindOne(...a) } }));
const messFindOne = vi.fn();
const membershipFindOne = vi.fn();
vi.mock("@/models/MessMembership", () => ({
  MessMembership: { findOne: (...a: unknown[]) => membershipFindOne(...a) },
}));

import { keepPreviousMonthOnly } from "@/lib/perf";
import { auditFieldLabelBn, auditMonthFilter, formatAuditValue } from "@/lib/audit-format";
import { GET as adminPaymentsGET } from "@/app/api/admin/payments/route";
import { GET as previewGET } from "@/app/api/messes/join/preview/route";

const read = (p: string) => readFileSync(p, "utf8");
const lean = (v: unknown) => ({ select: () => ({ lean: async () => v }) });
const req = (url: string) =>
  new Request(url, { headers: { "x-forwarded-for": `10.1.0.${Math.floor(Math.random() * 200) + 1}` } });

beforeEach(() => vi.clearAllMocks());

describe("task39 keepPreviousMonthOnly", () => {
  const prev = { total: 42 };
  it("drops previous data when messId changes", () => {
    const fn = keepPreviousMonthOnly<typeof prev>("mess-b");
    expect(fn(prev, { queryKey: ["summary", "mess-a", "2027-01"] })).toBeUndefined();
  });
  it("keeps previous data when only monthKey changes", () => {
    const fn = keepPreviousMonthOnly<typeof prev>("mess-a");
    expect(fn(prev, { queryKey: ["summary", "mess-a", "2026-12"] })).toBe(prev);
  });
  it("pages wire it instead of keepPreviousData", () => {
    for (const p of [
      "dashboard/page.tsx", "dashboard/meals/page.tsx", "dashboard/expenses/page.tsx",
      "dashboard/bills/page.tsx", "dashboard/deposits/page.tsx", "dashboard/members/page.tsx",
      "dashboard/summary/page.tsx", "dashboard/billing/page.tsx",
    ]) {
      const src = read(`src/app/(dashboard)/${p}`);
      expect(src, p).toContain("keepPreviousMonthOnly(activeMessId)");
      expect(src, p).not.toContain("keepPreviousData");
    }
  });
});

describe("task39 admin payments approved tab", () => {
  it("route registers Mess model for populate (cold-start safe)", () => {
    expect(read("src/app/api/admin/payments/route.ts")).toContain('import "@/models/Mess";');
    expect(read("src/app/api/messes/[messId]/audit/route.ts")).toContain('import "@/models/User";');
  });
  it("GET status=active returns items without MissingSchemaError", async () => {
    const doc = {
      _id: "sub1", messId: { _id: "m1", name: "আদর্শ মেস", plan: "pro", planExpiresAt: null },
      plan: "pro", gateway: "manual", trxId: "TESTQA123456", amountPaisa: 9900,
      status: "active", validFrom: null, validUntil: null,
      rawPayload: { billingCycle: "monthly", method: "bKash", note: "" },
      createdAt: new Date("2027-01-02T00:00:00Z"),
    };
    subscriptionFind.mockReturnValue({
      sort: () => ({ limit: () => ({ populate: async () => [doc] }) }),
    });
    const res = await adminPaymentsGET(req("http://x/api/admin/payments?status=active"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0].mess.name).toBe("আদর্শ মেস");
    expect(subscriptionFind).toHaveBeenCalledWith({ status: "active" });
  });
});

describe("task39 audit month filter + labels", () => {
  it("includes monthId:null events inside the Dhaka month", () => {
    const f = auditMonthFilter("month-id", "2027-01") as {
      $or: Array<Record<string, unknown>>;
    };
    expect(f.$or[0]).toEqual({ monthId: "month-id" });
    const nullLeg = f.$or[1] as { monthId: null; createdAt: { $gte: Date; $lt: Date } };
    expect(nullLeg.monthId).toBeNull();
    // Asia/Dhaka Jan 2027 = 2026-12-31T18:00Z .. 2027-01-31T18:00Z
    expect(nullLeg.createdAt.$gte.toISOString()).toBe("2026-12-31T18:00:00.000Z");
    expect(nullLeg.createdAt.$lt.toISOString()).toBe("2027-01-31T18:00:00.000Z");
  });
  it("unknown month still matches null-month events in range", () => {
    const f = auditMonthFilter(null, "2027-01") as { $or: unknown[] };
    expect(f.$or).toHaveLength(1);
  });
  it("all spec field keys have Bengali labels, numbers in Bengali digits", () => {
    for (const field of [
      "amount", "memberId", "displayName", "phone", "email", "billingCycle",
      "durationDays", "validUntil", "plan", "inviteCode", "reason",
      "approvedBy", "rejectedBy", "settledTransferKeys",
      "clearedNextMonthCarryForward", "mealSlots", "items",
    ]) {
      expect(auditFieldLabelBn(field), field).not.toBe(field);
    }
    expect(formatAuditValue("amount", 1000)).toBe("১০০০");
    expect(formatAuditValue("durationDays", 30)).toBe("৩০");
  });
});

describe("task39 join preview alreadyMember", () => {
  it("returns alreadyMember:true for an existing active member", async () => {
    getCurrentUser.mockResolvedValue({ _id: "user1" });
    membershipFindOne
      .mockReturnValueOnce(lean(null)) // claim lookup
      .mockReturnValueOnce(lean({ _id: "membership1" })); // already-member lookup
    messFindOne.mockReturnValue(lean({ _id: "m1", name: "আদর্শ মেস" }));
    const res = await previewGET(req("http://x/api/messes/join/preview?code=INV123"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      kind: "invite", messName: "আদর্শ মেস", alreadyMember: true,
    });
  });
  it("logged-out preview has no alreadyMember flag", async () => {
    getCurrentUser.mockResolvedValue(null);
    membershipFindOne.mockReturnValue(lean(null));
    messFindOne.mockReturnValue(lean({ _id: "m1", name: "আদর্শ মেস" }));
    const res = await previewGET(req("http://x/api/messes/join/preview?code=INV123"));
    expect(await res.json()).toEqual({ kind: "invite", messName: "আদর্শ মেস" });
  });
});
