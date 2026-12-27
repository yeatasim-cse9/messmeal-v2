import { describe, expect, it } from "vitest";
import { getDhakaTodayISO } from "@/lib/date";
import {
  bulkMealsSchema,
  defaultDateForMonth,
  quarterStepNumber,
} from "@/lib/validators/meal";

describe("bulkMealsSchema", () => {
  const valid = {
    date: "2026-12-23",
    entries: [
      { memberId: "m1", breakfast: 0.25, lunch: 0.75, dinner: 1.5, guestMeals: 2 },
      { memberId: "m2", breakfast: 0, lunch: 0, dinner: 0, guestMeals: 0 },
    ],
  };
  it("accepts valid 0.25-increment payload", () => {
    expect(bulkMealsSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects non-0.25 steps", () => {
    const bad = { ...valid, entries: [{ ...valid.entries[0], lunch: 0.3 }] };
    expect(bulkMealsSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects negative values", () => {
    const bad = { ...valid, entries: [{ ...valid.entries[0], dinner: -1 }] };
    expect(bulkMealsSchema.safeParse(bad).success).toBe(false);
  });
  it("rejects invalid dates", () => {
    expect(bulkMealsSchema.safeParse({ ...valid, date: "23-12-2026" }).success).toBe(false);
    expect(bulkMealsSchema.safeParse({ ...valid, date: "2026-13-01" }).success).toBe(false);
  });
  it("rejects over-max counts and empty entries", () => {
    const bad = { ...valid, entries: [{ ...valid.entries[0], breakfast: 5.5 }] };
    expect(bulkMealsSchema.safeParse(bad).success).toBe(false);
    expect(bulkMealsSchema.safeParse({ ...valid, entries: [] }).success).toBe(false);
  });
});

describe("quarterStepNumber (Task 35)", () => {
  it("accepts 0 / 0.25 / 0.5 / 0.75 / 1.25 and rejects 0.3", () => {
    for (const v of [0, 0.25, 0.5, 0.75, 1, 1.25]) {
      expect(quarterStepNumber(0, 5).safeParse(v).success).toBe(true);
    }
    expect(quarterStepNumber(0, 5).safeParse(0.3).success).toBe(false);
  });
});

describe("defaultDateForMonth", () => {
  it("returns today for the current Dhaka month", () => {
    const today = getDhakaTodayISO();
    expect(defaultDateForMonth(today.slice(0, 7))).toBe(today);
  });
  it("returns the 1st for past and future months", () => {
    expect(defaultDateForMonth("2020-01")).toBe("2020-01-01");
    expect(defaultDateForMonth("2099-12")).toBe("2099-12-01");
  });
});
