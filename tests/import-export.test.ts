import { describe, expect, it } from "vitest";
import {
  buildMonthlySummaryCsv,
  buildWhatsAppShareUrl,
  sanitizeCsvCell,
} from "@/lib/export";
import {
  legacyV2BackupSchema,
  mapLegacyMealCountToSlots,
} from "@/lib/validators/legacy-import";
import { calculateMonthLedger } from "@/services/accounting";

describe("sanitizeCsvCell", () => {
  it("neutralizes formula injection", () => {
    expect(sanitizeCsvCell("=1+1")).toBe(`"'=1+1"`);
    expect(sanitizeCsvCell("+cmd")).toBe(`"'+cmd"`);
    expect(sanitizeCsvCell("-100")).toBe(`"'-100"`);
    expect(sanitizeCsvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
    expect(sanitizeCsvCell("\t=1+1")).toContain("'");
  });
  it("preserves Bengali text and numbers, escapes quotes", () => {
    expect(sanitizeCsvCell("রাকিব")).toBe(`"রাকিব"`);
    expect(sanitizeCsvCell(1234.5)).toBe(`"1234.5"`);
    expect(sanitizeCsvCell('a"b')).toBe(`"a""b"`);
  });
});

describe("buildMonthlySummaryCsv", () => {
  it("starts with BOM and contains sanitized member rows", () => {
    const ledger = calculateMonthLedger({
      members: ["m1"],
      memberNames: { m1: "=রাকিব" },
      meals: [{ memberId: "m1", date: "2026-12-01", totalMeals: 3 }],
      expenses: [
        { category: "bazaar", source: "shared", amountPaisa: 30000 },
      ],
      deposits: [{ memberId: "m1", amountPaisa: 50000, status: "verified" }],
    });
    const csv = buildMonthlySummaryCsv({
      messName: "টেস্ট মেস",
      monthKey: "2026-12",
      monthLabel: "ডিসেম্বর ২০২৬",
      ledger,
    });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"'=রাকিব"`);
    expect(csv).toContain("হাতে নগদ");
    expect(csv).toContain("Reconciliation Delta");
  });
});

const validBackup = {
  version: 2,
  theme: "light",
  demo: false,
  members: [{ id: "m1", name: "রাকিব", phone: "01700000000", joined: "2026-12-01" }],
  months: {
    "2026-12": {
      meals: [{ id: "x1", date: "2026-12-01", memberId: "m1", count: 3 }],
      expenses: [
        {
          id: "e1",
          date: "2026-12-01",
          desc: "চাল",
          category: "bazaar",
          amount: 3200,
          source: "shared",
          paidBy: "",
        },
      ],
      bills: [{ id: "b1", name: "ইন্টারনেট", amount: 800, paidBy: "" }],
      deposits: [
        {
          id: "d1",
          date: "2026-12-01",
          memberId: "m1",
          amount: 3500,
          method: "bKash",
        },
      ],
    },
  },
  audit: [],
};

describe("legacyV2BackupSchema", () => {
  it("accepts a valid legacy v2 backup", () => {
    expect(legacyV2BackupSchema.safeParse(validBackup).success).toBe(true);
  });
  it("rejects months: null and version 1", () => {
    expect(
      legacyV2BackupSchema.safeParse({ ...validBackup, months: null }).success,
    ).toBe(false);
    expect(
      legacyV2BackupSchema.safeParse({ ...validBackup, version: 1 }).success,
    ).toBe(false);
  });
  it("rejects prototype pollution keys", () => {
    const months = JSON.parse(
      '{"__proto__":{"meals":[],"expenses":[],"bills":[],"deposits":[]}}',
    ) as Record<string, unknown>;
    expect(
      legacyV2BackupSchema.safeParse({ ...validBackup, months }).success,
    ).toBe(false);
  });
  it("rejects negative amounts", () => {
    const bad = structuredClone(validBackup);
    bad.months["2026-12"]!.expenses[0]!.amount = -5;
    expect(legacyV2BackupSchema.safeParse(bad).success).toBe(false);
  });
});

describe("mapLegacyMealCountToSlots", () => {
  it("maps known counts exactly", () => {
    expect(mapLegacyMealCountToSlots(3)).toEqual({
      breakfast: 1, lunch: 1, dinner: 1, guestMeals: 0,
    });
    expect(mapLegacyMealCountToSlots(2.5)).toEqual({
      breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 0,
    });
    expect(mapLegacyMealCountToSlots(2)).toEqual({
      breakfast: 0, lunch: 1, dinner: 1, guestMeals: 0,
    });
    expect(mapLegacyMealCountToSlots(4.5)).toEqual({
      breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 2,
    });
  });
  it("preserves totals", () => {
    for (const count of [0.5, 1, 2, 2.5, 3, 4.5]) {
      const s = mapLegacyMealCountToSlots(count);
      expect(s.breakfast + s.lunch + s.dinner + s.guestMeals).toBe(count);
    }
  });
});

describe("buildWhatsAppShareUrl", () => {
  it("encodes Bengali text", () => {
    const url = buildWhatsAppShareUrl("মেসের হিসাব ৳500");
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1]!)).toBe("মেসের হিসাব ৳500");
  });
});
