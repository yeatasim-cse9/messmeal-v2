import { describe, expect, it } from "vitest";
import {
  auditActionsForCategory,
  auditFieldLabelBn,
  extractChangedFields,
  formatAuditValue,
  formatDhakaDateTime,
  getAuditDiffKind,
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
      { field: "desc", labelBn: "বিবরণ", beforeText: "চাল", afterText: "চাল ও ডাল" },
      {
        field: "amountPaisa",
        labelBn: "পরিমাণ",
        beforeText: "৳১,০০০",
        afterText: "৳১,২৫০.৫০",
      },
    ]);
  });

  it("returns created fields when before is null", () => {
    const diffs = extractChangedFields(null, {
      name: "ইন্টারনেট",
      amountPaisa: 80000,
      createdAt: "x",
    });
    expect(diffs.map((d) => d.field)).toEqual(["name", "amountPaisa"]);
    expect(diffs[1]?.afterText).toBe("৳৮০০");
    expect(diffs[0]?.beforeText).toBe("—");
  });

  it("returns empty for identical or non-object input", () => {
    expect(extractChangedFields({ a: 1 }, { a: 1 })).toEqual([]);
    expect(extractChangedFields(null, null)).toEqual([]);
  });
});

describe("formatDhakaDateTime", () => {
  it("formats in Asia/Dhaka deterministically with Bengali time period", () => {
    // Dhaka is UTC+6: 10:02Z == বিকাল ৪:০২ in Dhaka.
    expect(formatDhakaDateTime("2026-12-27T10:02:00.000Z")).toBe(
      "২৭ ডিসেম্বর, ২০২৬ · বিকাল ৪:০২",
    );
    // 2026-12-23T19:04:00Z == 2026-12-24 রাত ১:০৪ in Dhaka.
    expect(formatDhakaDateTime("2026-12-23T19:04:00.000Z")).toBe(
      "২৪ ডিসেম্বর, ২০২৬ · রাত ১:০৪",
    );
    expect(formatDhakaDateTime("not-a-date")).toBe("—");
  });

  it("names every Bengali day-part (ভোর/সকাল/দুপুর/বিকাল/সন্ধ্যা/রাত)", () => {
    // [UTC instant, expected Dhaka time text] — all on ২৭ ডিসেম্বর in Dhaka.
    const cases: Array<[string, string]> = [
      ["2026-12-26T23:02:00.000Z", "ভোর ৫:০২"], // Dhaka 05:02
      ["2026-12-27T03:02:00.000Z", "সকাল ৯:০২"], // Dhaka 09:02
      ["2026-12-27T06:02:00.000Z", "দুপুর ১২:০২"], // Dhaka 12:02
      ["2026-12-27T08:02:00.000Z", "দুপুর ২:০২"], // Dhaka 14:02
      ["2026-12-27T10:02:00.000Z", "বিকাল ৪:০২"], // Dhaka 16:02
      ["2026-12-27T12:30:00.000Z", "সন্ধ্যা ৬:৩০"], // Dhaka 18:30
      ["2026-12-27T15:15:00.000Z", "রাত ৯:১৫"], // Dhaka 21:15
      ["2026-12-26T18:05:00.000Z", "রাত ১২:০৫"], // Dhaka 00:05
    ];
    for (const [iso, timeText] of cases) {
      expect(formatDhakaDateTime(iso), iso).toBe(
        `২৭ ডিসেম্বর, ২০২৬ · ${timeText}`,
      );
    }
  });

  it("switches day-part at the boundary hours", () => {
    // Dhaka hour -> period; UTC instant is Dhaka hour minus 6.
    const boundaries: Array<[string, string]> = [
      ["2026-12-26T21:59:00.000Z", "রাত ৩:৫৯"], // Dhaka 03:59
      ["2026-12-26T22:00:00.000Z", "ভোর ৪:০০"], // Dhaka 04:00
      ["2026-12-27T00:00:00.000Z", "সকাল ৬:০০"], // Dhaka 06:00
      ["2026-12-27T05:59:00.000Z", "সকাল ১১:৫৯"], // Dhaka 11:59
      ["2026-12-27T09:00:00.000Z", "বিকাল ৩:০০"], // Dhaka 15:00
      ["2026-12-27T11:59:00.000Z", "বিকাল ৫:৫৯"], // Dhaka 17:59
      ["2026-12-27T12:00:00.000Z", "সন্ধ্যা ৬:০০"], // Dhaka 18:00
      ["2026-12-27T13:59:00.000Z", "সন্ধ্যা ৭:৫৯"], // Dhaka 19:59
      ["2026-12-27T14:00:00.000Z", "রাত ৮:০০"], // Dhaka 20:00
    ];
    for (const [iso, timeText] of boundaries) {
      expect(formatDhakaDateTime(iso), iso).toBe(
        `২৭ ডিসেম্বর, ২০২৬ · ${timeText}`,
      );
    }
  });
});

describe("audit field labels and values (Task 32 part 1)", () => {
  it("labels every user-listed key in Bengali", () => {
    const expected: Record<string, string> = {
      date: "তারিখ", desc: "বিবরণ", description: "বিবরণ", name: "নাম",
      displayName: "সদস্যের নাম", category: "ধরন", source: "উৎস",
      amountPaisa: "পরিমাণ", bakiPaidPaisa: "বাকি শোধ",
      bakiRemainingPaisa: "বাকি আছে", paidByMemberId: "পরিশোধকারী",
      memberId: "সদস্য", status: "অবস্থা", role: "ভূমিকা",
      totalMeals: "মোট মিল", breakfast: "সকাল", lunch: "দুপুর",
      dinner: "রাত", guest: "গেস্ট", isPaid: "বিল পরিশোধ",
      trxId: "TrxID", method: "মাধ্যম", note: "নোট",
      carryForward: "জের স্থানান্তর", monthKey: "মাস",
    };
    for (const [field, label] of Object.entries(expected)) {
      expect(auditFieldLabelBn(field), field).toBe(label);
    }
  });

  it("maps enum values to Bengali", () => {
    expect(formatAuditValue("category", "bazaar")).toBe("বাজার");
    expect(formatAuditValue("category", "other")).toBe("অন্যান্য");
    expect(formatAuditValue("source", "shared")).toBe("মেস ফান্ড");
    expect(formatAuditValue("source", "baki")).toBe("দোকানে বাকি");
    expect(formatAuditValue("paidFrom", "personal")).toBe("ব্যক্তিগত");
    expect(formatAuditValue("status", "pending")).toBe("পেন্ডিং");
    expect(formatAuditValue("status", "verified")).toBe("ভেরিফায়েড");
    expect(formatAuditValue("status", "locked")).toBe("লকড");
    expect(formatAuditValue("role", "co_manager")).toBe("কো-ম্যানেজার");
    expect(formatAuditValue("method", "bKash")).toBe("বিকাশ");
    expect(formatAuditValue("method", "cash")).toBe("নগদ টাকা");
    expect(formatAuditValue("claimStatus", "unclaimed")).toBe("লিংক করা হয়নি");
    expect(formatAuditValue("isPaid", true)).toBe("পরিশোধ হয়েছে");
    expect(formatAuditValue("isPaid", false)).toBe("পরিশোধ হয়নি");
    expect(formatAuditValue("carryForward", true)).toBe("হ্যাঁ");
  });

  it("formats dates, month keys, meal numbers and paisa in Bengali", () => {
    expect(formatAuditValue("date", "2026-12-24")).toBe("২৪ ডিসেম্বর ২০২৬");
    expect(formatAuditValue("monthKey", "2026-12")).toBe("ডিসেম্বর ২০২৬");
    expect(formatAuditValue("nextMonthKey", "2027-01")).toBe("জানুয়ারি ২০২৭");
    expect(formatAuditValue("breakfast", 0.5)).toBe("০.৫");
    expect(formatAuditValue("totalMeals", 3)).toBe("৩");
    expect(formatAuditValue("mealRatePaisa", 5425)).toBe("৳৫৪.২৫");
    expect(formatAuditValue("trxId", "ABC123XYZ")).toBe("ABC123XYZ");
  });

  it("hides ObjectIds, resolving member names when available", () => {
    const payer = "64b64c2f4f1a2b3c4d5e6f70";
    const other = "64b64c2f4f1a2b3c4d5e6f71";
    const memberNames = new Map([[payer, "রহিম"]]);
    // Unresolved on creation: row omitted, hex never shown.
    expect(
      extractChangedFields(null, { desc: "চাল", paidByMemberId: payer }),
    ).toEqual([
      { field: "desc", labelBn: "বিবরণ", beforeText: "—", afterText: "চাল" },
    ]);
    // Resolved: name shown.
    expect(
      extractChangedFields(null, { paidByMemberId: payer }, { memberNames })[0]
        ?.afterText,
    ).toBe("রহিম");
    // Update with one side unresolved: placeholder, not hex.
    const diffs = extractChangedFields(
      { paidByMemberId: other },
      { paidByMemberId: payer },
      { memberNames },
    );
    expect(diffs[0]).toMatchObject({
      beforeText: "অজানা সদস্য",
      afterText: "রহিম",
    });
    expect(JSON.stringify(diffs)).not.toMatch(/[a-f0-9]{24}/i);
    // Member-id arrays resolve to joined names; unresolved arrays hide.
    expect(
      formatAuditValue("splitAmongMemberIds", [payer, other], { memberNames }),
    ).toBe("রহিম");
    expect(formatAuditValue("splitAmongMemberIds", [other])).toBeNull();
    // Embedded hex in free text is scrubbed.
    expect(formatAuditValue("note", `ref ${other}`)).toBe("ref •••");
  });

  it("filters noise keys and zero-only internal defaults on creation", () => {
    const diffs = extractChangedFields(null, {
      id: "64b64c2f4f1a2b3c4d5e6f70",
      _id: "x", messId: "m", monthId: "mo", createdBy: "u", updatedBy: "u",
      createdAt: "t", updatedAt: "t", version: 3, isDeleted: false,
      __v: 0, receiptImage: "data:image/png;base64,AAA",
      desc: "চাল", amountPaisa: 50000, bakiPaidPaisa: 0,
      bakiRemainingPaisa: 0, guestMeals: 0, hasReceipt: false,
      note: "", paidAt: null,
    });
    expect(diffs.map((d) => d.field)).toEqual(["desc", "amountPaisa"]);
  });

  it("still shows zero changes on update and classifies diff kind", () => {
    expect(getAuditDiffKind(null, {})).toBe("create");
    expect(getAuditDiffKind({}, null)).toBe("delete");
    expect(getAuditDiffKind({}, {})).toBe("update");
    expect(getAuditDiffKind(null, null)).toBe("none");
    const diffs = extractChangedFields(
      { bakiRemainingPaisa: 20000, isPaid: false },
      { bakiRemainingPaisa: 0, isPaid: true },
    );
    expect(diffs).toEqual([
      {
        field: "bakiRemainingPaisa", labelBn: "বাকি আছে",
        beforeText: "৳২০০", afterText: "৳০",
      },
      {
        field: "isPaid", labelBn: "বিল পরিশোধ",
        beforeText: "পরিশোধ হয়নি", afterText: "পরিশোধ হয়েছে",
      },
    ]);
    // Deletion snapshot reads from before.
    const deleted = extractChangedFields({ name: "ইন্টারনেট", note: "" }, null);
    expect(deleted).toEqual([
      { field: "name", labelBn: "নাম", beforeText: "ইন্টারনেট", afterText: "—" },
    ]);
  });

  it("never JSON-stringifies nested objects with ids", () => {
    const text = formatAuditValue("openingBalances", [
      { memberId: "64b64c2f4f1a2b3c4d5e6f70", openingBalancePaisa: 10000 },
    ]);
    expect(text).toBe("১টি");
    expect(formatAuditValue("counts", { members: 5, meals: 120 })).toBe(
      "সদস্য: ৫ · মিল: ১২০",
    );
  });
});
