import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ requireAuth: vi.fn() }));

import { isSuperAdminEmail } from "@/lib/admin";
import {
  PRO_PRICING,
  computeProValidUntil,
  getEffectivePlan,
} from "@/lib/plans";
import {
  adminPaymentDecisionSchema,
  upgradeRequestSchema,
} from "@/lib/validators/billing";

describe("isSuperAdminEmail", () => {
  it("matches case-insensitively with whitespace trimming", () => {
    expect(
      isSuperAdminEmail(" Admin@Example.com ", "other@x.com, admin@example.com"),
    ).toBe(true);
  });
  it("rejects non-admin and empty emails", () => {
    expect(isSuperAdminEmail("user@example.com", "admin@example.com")).toBe(false);
    expect(isSuperAdminEmail("", "admin@example.com")).toBe(false);
    expect(isSuperAdminEmail(null, "admin@example.com")).toBe(false);
    expect(isSuperAdminEmail("admin@example.com", "")).toBe(false);
  });
});

describe("computeProValidUntil", () => {
  const now = new Date("2026-12-24T00:00:00.000Z");
  it("starts from now when expired or null", () => {
    expect(computeProValidUntil(null, 30, now).toISOString()).toBe(
      "2027-01-23T00:00:00.000Z",
    );
    expect(
      computeProValidUntil(new Date("2026-12-01T00:00:00.000Z"), 30, now).toISOString(),
    ).toBe("2027-01-23T00:00:00.000Z");
  });
  it("extends from existing expiry when still active (no lost days)", () => {
    expect(
      computeProValidUntil(new Date("2027-01-10T00:00:00.000Z"), 30, now).toISOString(),
    ).toBe("2027-02-09T00:00:00.000Z");
  });
});

describe("getEffectivePlan", () => {
  const now = new Date("2026-12-24T00:00:00.000Z");
  it("downgrades expired pro to free", () => {
    expect(
      getEffectivePlan(
        { plan: "pro", planExpiresAt: new Date("2026-12-20T00:00:00.000Z") },
        now,
      ),
    ).toEqual({ plan: "free", isExpired: true, daysRemaining: 0 });
  });
  it("keeps active pro with days remaining", () => {
    const r = getEffectivePlan(
      { plan: "pro", planExpiresAt: new Date("2027-01-23T00:00:00.000Z") },
      now,
    );
    expect(r.plan).toBe("pro");
    expect(r.isExpired).toBe(false);
    expect(r.daysRemaining).toBe(30);
  });
  it("free stays free", () => {
    expect(getEffectivePlan({ plan: "free" }, now).plan).toBe("free");
  });
});

describe("pricing + schemas", () => {
  it("pricing constants", () => {
    expect(PRO_PRICING.monthly.amountPaisa).toBe(9900);
    expect(PRO_PRICING.yearly.amountPaisa).toBe(99900);
    expect(PRO_PRICING.yearly.durationDays).toBe(365);
  });
  it("upgradeRequestSchema accepts valid and strips phone separators", () => {
    const r = upgradeRequestSchema.parse({
      billingCycle: "yearly",
      method: "Nagad",
      senderPhone: "018-1234-5678",
      trxId: "9HX7K2LMNP",
    });
    expect(r.senderPhone).toBe("01812345678");
  });
  it("rejects bad phone, short trxId, invalid method/cycle", () => {
    const base = {
      billingCycle: "monthly",
      method: "bKash",
      senderPhone: "01712345678",
      trxId: "9HX7K2LMNP",
    };
    expect(upgradeRequestSchema.safeParse({ ...base, senderPhone: "" }).success).toBe(false);
    expect(upgradeRequestSchema.safeParse({ ...base, senderPhone: "01212345678" }).success).toBe(false);
    expect(upgradeRequestSchema.safeParse({ ...base, trxId: "abc" }).success).toBe(false);
    expect(upgradeRequestSchema.safeParse({ ...base, method: "Rocket" }).success).toBe(false);
    expect(upgradeRequestSchema.safeParse({ ...base, billingCycle: "weekly" }).success).toBe(false);
  });
  it("admin decision schema", () => {
    expect(adminPaymentDecisionSchema.parse({ decision: "approve" }).note).toBe("");
    expect(adminPaymentDecisionSchema.safeParse({ decision: "maybe" }).success).toBe(false);
  });
});
