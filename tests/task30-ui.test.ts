import { describe, expect, it } from "vitest";
import { verifiedRunningTotalsByDate } from "@/lib/deposit-running";
import { formatBDT } from "@/lib/money";
describe("Task 30 deposits running total", () => {
  it("cumulative verified only, date order regardless of input order", () => {
    const m = verifiedRunningTotalsByDate([
      { date: "2026-12-03", status: "verified", amountPaisa: 50000 },
      { date: "2026-12-01", status: "verified", amountPaisa: 100000 },
      { date: "2026-12-01", status: "pending", amountPaisa: 99900 },
      { date: "2026-12-02", status: "verified", amountPaisa: 25000 },
      { date: "2026-12-02", status: "rejected", amountPaisa: 70000 },
    ]);
    expect(m.get("2026-12-01")).toBe(100000);
    expect(m.get("2026-12-02")).toBe(125000);
    expect(m.get("2026-12-03")).toBe(175000);
    const carry = verifiedRunningTotalsByDate([
      { date: "2026-12-01", status: "verified", amountPaisa: 100000 },
      { date: "2026-12-05", status: "pending", amountPaisa: 50000 },
    ]);
    expect(carry.get("2026-12-05")).toBe(100000);
  });
  it("formatBDT uses Bengali digits consistently", () => {
    expect(formatBDT(5450)).toBe("৳৫৪.৫০");
  });
});
