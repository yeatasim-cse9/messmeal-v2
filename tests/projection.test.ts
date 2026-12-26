import { describe, expect, it } from "vitest";
import { calculateMemberMonthProjection } from "@/lib/projection";

const base = {
  monthKey: "2026-12",
  monthStatus: "open",
  todayIso: "2026-12-16",
  memberMeals: 30,
  mealRatePaisa: 6000,
  memberCurrentBalancePaisa: 100000,
};

describe("calculateMemberMonthProjection", () => {
  it("projects remaining food cost and positive end balance", () => {
    const p = calculateMemberMonthProjection(base)!;
    expect(p.elapsedDays).toBe(16);
    expect(p.remainingDays).toBe(15);
    expect(p.dailyAvgMeals).toBeCloseTo(1.875);
    // 1.875 * 15 * 6000 = 168750
    expect(p.projectedAdditionalFoodCostPaisa).toBe(168750);
    expect(p.projectedEndBalancePaisa).toBe(-68750);
  });

  it("positive projected balance when deposit covers remaining meals", () => {
    const p = calculateMemberMonthProjection({
      ...base,
      memberCurrentBalancePaisa: 300000,
    })!;
    expect(p.projectedEndBalancePaisa).toBe(131250);
  });

  it("null for locked month", () => {
    expect(
      calculateMemberMonthProjection({ ...base, monthStatus: "locked" }),
    ).toBeNull();
  });

  it("null for past/other month", () => {
    expect(
      calculateMemberMonthProjection({ ...base, monthKey: "2026-11" }),
    ).toBeNull();
  });

  it("null before 3 elapsed days and on last day", () => {
    expect(
      calculateMemberMonthProjection({ ...base, todayIso: "2026-12-02" }),
    ).toBeNull();
    expect(
      calculateMemberMonthProjection({ ...base, todayIso: "2026-12-31" }),
    ).toBeNull();
  });

  it("null for zero meals or zero rate", () => {
    expect(
      calculateMemberMonthProjection({ ...base, memberMeals: 0 }),
    ).toBeNull();
    expect(
      calculateMemberMonthProjection({ ...base, mealRatePaisa: 0 }),
    ).toBeNull();
  });
});
