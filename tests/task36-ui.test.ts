import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSettlementShareText } from "@/lib/summary-format";
const read = (p: string) => readFileSync(p, "utf8");
describe("Task 36 button width / form consistency", () => {
  it("no raw visible file inputs: sr-only + dashed Bengali picker everywhere", () => {
    const settings = read("src/app/(dashboard)/dashboard/settings/page.tsx");
    expect(settings).toContain("JSON ব্যাকআপ ফাইল বেছে নিন (.json)");
    expect(settings).toContain('className="sr-only"');
    expect(settings).not.toContain("file:mr-3");
    const receipt = read("src/components/transparency/ReceiptPicker.tsx");
    expect(receipt).toContain("border-dashed border-border bg-muted/30");
    expect(receipt).toContain('className="sr-only"');
  });
  it("settings: short preset labels, one slot header, equal grids", () => {
    const s = read("src/app/(dashboard)/dashboard/settings/page.tsx");
    expect(s).toContain('"রমজান 🌙"');
    expect(s).toContain("grid-cols-[minmax(0,1fr)_5.5rem_2.5rem]");
    expect(s.match(/স্লটের নাম/g)).toHaveLength(2); // header + sr-only label
    expect(s).toContain("মাসিক CSV");
    expect(s).toContain("পিডিএফ / প্রিন্ট");
  });
  it("share text totalMeals in Bengali digits", () => {
    const text = buildSettlementShareText({
      messName: "মেস", monthLabel: "ডিসেম্বর ২০২৬", mealRatePaisa: 5000,
      totalMeals: 11.5, cashInHandPaisa: 0, bakiDuePaisa: 0,
      transfers: [], mode: "fund",
    });
    expect(text).toContain("মোট মিল: ১১.৫");
  });
  it("404 equal grid, offline rounded-xl w-full", () => {
    expect(read("src/app/not-found.tsx")).toContain("grid grid-cols-2 gap-2");
    const off = read("src/app/(public)/offline/page.tsx");
    expect(off).toContain("rounded-xl");
    expect(off).toContain("w-full");
    expect(off).not.toContain("rounded-lg");
  });
});
