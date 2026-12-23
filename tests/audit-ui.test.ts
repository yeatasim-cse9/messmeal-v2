import { describe, expect, it } from "vitest";
import {
  auditActionsForCategory,
  extractChangedFields,
  formatDhakaDateTime,
  getAuditMeta,
} from "@/lib/audit-format";

describe("getAuditMeta", () => {
  it("maps major actions to Bengali labels and categories", () => {
    expect(getAuditMeta("MEALS_BULK_UPDATED").category).toBe("meal");
    expect(getAuditMeta("EXPENSE_DELETED")).toMatchObject({
      category: "expense",
      tone: "danger",
    });
    expect(getAuditMeta("BAKI_PAYMENT_RECORDED").category).toBe("expense");
    expect(getAuditMeta("BILL_CREATED").category).toBe("bill");
    expect(getAuditMeta("DEPOSIT_VERIFIED")).toMatchObject({
      category: "deposit",
      tone: "positive",
    });
    expect(getAuditMeta("DEPOSIT_UPDATED").category).toBe("deposit");
    expect(getAuditMeta("MANAGER_TRANSFERRED").category).toBe("member");
    expect(getAuditMeta("MONTH_CLOSED").category).toBe("month");
    expect(getAuditMeta("MESS_CREATED").category).toBe("mess");
    for (const a of ["MEMBER_LEFT", "MONTH_REOPENED", "DEPOSIT_REJECTED"]) {
      expect(getAuditMeta(a).labelBn).toMatch(/[ঀ-৿]/);
    }
  });

  it("handles unknown actions gracefully", () => {
    const meta = getAuditMeta("SOMETHING_NEW");
    expect(meta.labelBn).toBe("SOMETHING_NEW");
    expect(meta.tone).toBe("neutral");
  });

  it("category action lists cover the filter map", () => {
    expect(auditActionsForCategory("meal")).toContain("MEAL_SELF_UPDATED");
    expect(auditActionsForCategory("deposit")).toContain("DEPOSIT_VERIFIED");
    expect(auditActionsForCategory("month")).toEqual(
      expect.arrayContaining(["MONTH_CLOSED", "MONTH_REOPENED"]),
    );
  });
});

describe("extractChangedFields", () => {
  it("detects changes, skips internal/unchanged, formats paisa", () => {
    const diffs = extractChangedFields(
      { _id: "a", __v: 1, desc: "চাল", amountPaisa: 100000, messId: "m" },
      { _id: "a", __v: 2, desc: "চাল ও ডাল", amountPaisa: 125050, messId: "m" },
    );
    expect(diffs).toEqual([
      { field: "desc", beforeText: "চাল", afterText: "চাল ও ডাল" },
      { field: "amountPaisa", beforeText: "৳1,000", afterText: "৳1,250.50" },
    ]);
  });

  it("returns created fields when before is null", () => {
    const diffs = extractChangedFields(null, {
      name: "ইন্টারনেট",
      amountPaisa: 80000,
      createdAt: "x",
    });
    expect(diffs.map((d) => d.field)).toEqual(["name", "amountPaisa"]);
    expect(diffs[1]?.afterText).toBe("৳800");
    expect(diffs[0]?.beforeText).toBe("—");
  });

  it("returns empty for identical or non-object input", () => {
    expect(extractChangedFields({ a: 1 }, { a: 1 })).toEqual([]);
    expect(extractChangedFields(null, null)).toEqual([]);
  });
});

describe("formatDhakaDateTime", () => {
  it("formats in Asia/Dhaka deterministically", () => {
    // 2026-12-23T19:04:00Z == 2026-12-24 01:04 in Dhaka (UTC+6).
    const out = formatDhakaDateTime("2026-12-23T19:04:00.000Z");
    expect(out).toContain("২৪");
    expect(out).toContain("ডিসেম্বর");
    expect(out).toContain("২০২৬");
    expect(formatDhakaDateTime("not-a-date")).toBe("—");
  });
});
