import { describe, expect, it } from "vitest";
import {
  buildSettlementShareText,
  sliceRecentDailyMeals,
} from "@/lib/summary-format";

const day = (d: number, totalMeals = d) => ({
  date: `2026-12-${String(d).padStart(2, "0")}`,
  totalMeals,
});

describe("sliceRecentDailyMeals", () => {
  it("handles empty array", () => {
    expect(sliceRecentDailyMeals([])).toEqual([]);
  });

  it("returns all days when fewer than 14, sorted ascending", () => {
    const input = [day(3), day(1), day(2)];
    expect(sliceRecentDailyMeals(input).map((d) => d.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
  });

  it("keeps only the latest 14 days when more than 14", () => {
    const input = Array.from({ length: 20 }, (_, i) => day(i + 1));
    const result = sliceRecentDailyMeals(input);
    expect(result).toHaveLength(14);
    expect(result[0]!.date).toBe("2026-12-07");
    expect(result[13]!.date).toBe("2026-12-20");
  });

  it("respects a custom limit", () => {
    const input = Array.from({ length: 10 }, (_, i) => day(i + 1));
    expect(sliceRecentDailyMeals(input, 3).map((d) => d.date)).toEqual([
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
    ]);
  });
});

describe("buildSettlementShareText", () => {
  const base = {
    messName: "ব্যাচেলর মেস",
    monthLabel: "ডিসেম্বর ২০২৬",
    mealRatePaisa: 5425,
    totalMeals: 120,
    cashInHandPaisa: 150000,
    bakiDuePaisa: 26000,
  };

  it("formats fund mode in Bengali", () => {
    const text = buildSettlementShareText({
      ...base,
      mode: "fund",
      transfers: [
        { from: "রাকিব", to: "Mess Fund", amountPaisa: 50000 },
        { from: "Mess Fund", to: "দোকান (বাকি)", amountPaisa: 26000 },
      ],
    });
    expect(text).toContain("ব্যাচেলর মেস — ডিসেম্বর ২০২৬ মাসের হিসাব");
    expect(text).toContain("Meal Rate: ৳54.25 / মিল");
    expect(text).toContain("হাতে নগদ (Mess Fund): ৳1,500");
    expect(text).toContain("দোকানে বাকি: ৳260");
    expect(text).toContain("সেটেলমেন্ট (মেস ফান্ড ভিত্তিক):");
    expect(text).toContain("1. রাকিব → Mess Fund: ৳500");
    expect(text).toContain("2. Mess Fund → দোকান (বাকি): ৳260");
  });

  it("formats p2p mode with reason", () => {
    const text = buildSettlementShareText({
      ...base,
      mode: "p2p",
      transfers: [
        { from: "রাকিব", to: "সাকিব", amountPaisa: 12345, reason: "মিলের হিসাব" },
      ],
    });
    expect(text).toContain("সরাসরি P2P, ন্যূনতম লেনদেন");
    expect(text).toContain("রাকিব → সাকিব: ৳123.45 (মিলের হিসাব)");
  });

  it("handles empty settlement", () => {
    const text = buildSettlementShareText({
      ...base,
      bakiDuePaisa: 0,
      mode: "fund",
      transfers: [],
    });
    expect(text).toContain("সবার হিসাব মিলে গেছে");
  });
});
