import { describe, expect, it } from "vitest";
import { getDhakaTodayISO } from "@/lib/date";
import {
  bulkMealsSchema,
  canMemberSelfEditMeal,
  defaultDateForMonth,
} from "@/lib/validators/meal";

// 2026-12-23 15:00 UTC = 21:00 Asia/Dhaka (UTC+6). Today Dhaka: 2026-12-23.
const evening = new Date("2026-12-23T15:00:00Z");

describe("canMemberSelfEditMeal", () => {
  it("blocks past dates", () => {
    expect(canMemberSelfEditMeal("2026-12-22", 22, evening).allowed).toBe(false);
  });
  it("blocks today", () => {
    const r = canMemberSelfEditMeal("2026-12-23", 22, evening);
    expect(r.allowed).toBe(false);
    expect(r.reason).toContain("ম্যানেজার");
  });
  it("allows tomorrow at 21:59 Dhaka with cutoff 22", () => {
    const now = new Date("2026-12-23T15:59:00Z"); // 21:59 Dhaka
    expect(canMemberSelfEditMeal("2026-12-24", 22, now).allowed).toBe(true);
  });
  it("blocks tomorrow at 22:00 Dhaka with cutoff 22", () => {
    const now = new Date("2026-12-23T16:00:00Z"); // 22:00 Dhaka
    const r = canMemberSelfEditMeal("2026-12-24", 22, now);
    expect(r.allowed).toBe(false);
    expect(r.reason).toContain("শেষ");
  });
  it("allows day after tomorrow even after cutoff", () => {
    const now = new Date("2026-12-23T16:30:00Z"); // 22:30 Dhaka
    expect(canMemberSelfEditMeal("2026-12-25", 22, now).allowed).toBe(true);
  });
});

describe("bulkMealsSchema", () => {
  const valid = {
    date: "2026-12-23",
    entries: [
      { memberId: "m1", breakfast: 0.5, lunch: 1, dinner: 1.5, guestMeals: 2 },
      { memberId: "m2", breakfast: 0, lunch: 0, dinner: 0, guestMeals: 0 },
    ],
  };
  it("accepts valid 0.5-increment payload", () => {
    expect(bulkMealsSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects non-0.5 steps", () => {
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
