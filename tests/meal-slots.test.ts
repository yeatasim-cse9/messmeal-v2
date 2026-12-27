import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import {
  MEAL_SLOT_PRESETS,
  extractEntrySlots,
  normalizeMealSlotPayload,
  resolveMessMealSlots,
  sumMealSlots,
} from "@/lib/meal-slots";
import { mealSlotsSchema } from "@/lib/validators/meal";
import { MealEntry } from "@/models/MealEntry";

const oid = () => new Types.ObjectId();

describe("meal slot presets + resolve", () => {
  it("regular preset is the legacy default", () => {
    expect(MEAL_SLOT_PRESETS.regular.slots.map((s) => s.key)).toEqual([
      "breakfast", "lunch", "dinner", "guestMeals",
    ]);
    expect(resolveMessMealSlots(undefined)).toEqual(
      MEAL_SLOT_PRESETS.regular.slots,
    );
    expect(resolveMessMealSlots([])).toEqual(MEAL_SLOT_PRESETS.regular.slots);
    expect(resolveMessMealSlots(null)).toEqual(
      MEAL_SLOT_PRESETS.regular.slots,
    );
  });

  it("ramadan + two-meal presets", () => {
    expect(MEAL_SLOT_PRESETS.ramadan.slots.map((s) => s.label)).toEqual([
      "সেহরি", "ইফতার", "রাত", "গেস্ট",
    ]);
    expect(MEAL_SLOT_PRESETS.two_meal.slots).toHaveLength(3);
  });

  it("resolve returns a copy (preset never mutated)", () => {
    const slots = resolveMessMealSlots(undefined);
    slots[0]!.label = "বদলানো";
    expect(MEAL_SLOT_PRESETS.regular.slots[0]!.label).toBe("সকাল");
    expect(MEAL_SLOT_PRESETS.regular.slots[0]!.defaultCount).toBe(0.25);
  });
});

describe("extractEntrySlots + sumMealSlots", () => {
  it("legacy entry under regular config", () => {
    const slots = extractEntrySlots(
      { breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 2 },
      MEAL_SLOT_PRESETS.regular.slots,
    );
    expect(slots).toEqual({
      breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 2,
    });
    expect(sumMealSlots(slots)).toBe(4.5);
  });

  it("legacy entry under ramadan config keeps dinner/guest, zeros new", () => {
    const slots = extractEntrySlots(
      { breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 0 },
      MEAL_SLOT_PRESETS.ramadan.slots,
    );
    expect(slots).toEqual({ sehri: 0, iftar: 0, dinner: 1, guestMeals: 0 });
  });

  it("custom entry preserves historical extra keys", () => {
    const slots = extractEntrySlots(
      {
        breakfast: 0, lunch: 0, dinner: 1, guestMeals: 0,
        customSlots: { sehri: 1, iftar: 0.5, dinner: 1, guestMeals: 0 },
      },
      MEAL_SLOT_PRESETS.regular.slots,
    );
    expect(slots.sehri).toBe(1);
    expect(slots.iftar).toBe(0.5);
    expect(sumMealSlots(slots)).toBe(2.5);
  });

  it("sum rounds to 2 decimals", () => {
    expect(sumMealSlots({ a: 0.1, b: 0.2 })).toBe(0.3);
  });
});

describe("normalizeMealSlotPayload", () => {
  it("accepts slots record and fills missing with 0", () => {
    expect(
      normalizeMealSlotPayload(
        { slots: { sehri: 1, iftar: 0.5 } },
        MEAL_SLOT_PRESETS.ramadan.slots,
      ),
    ).toEqual({ sehri: 1, iftar: 0.5, dinner: 0, guestMeals: 0 });
  });

  it("accepts legacy payload under regular config", () => {
    expect(
      normalizeMealSlotPayload(
        { breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 0 },
        MEAL_SLOT_PRESETS.regular.slots,
      ),
    ).toEqual({ breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 0 });
  });

  it("rejects unknown key, over-max and non-half steps", () => {
    expect(() =>
      normalizeMealSlotPayload(
        { slots: { brunch: 1 } },
        MEAL_SLOT_PRESETS.regular.slots,
      ),
    ).toThrow();
    expect(() =>
      normalizeMealSlotPayload(
        { slots: { lunch: 5.5 } },
        MEAL_SLOT_PRESETS.regular.slots,
      ),
    ).toThrow();
    expect(() =>
      normalizeMealSlotPayload(
        { slots: { lunch: 0.3 } },
        MEAL_SLOT_PRESETS.regular.slots,
      ),
    ).toThrow();
  });
});

describe("mealSlotsSchema validation", () => {
  it("accepts ramadan preset", () => {
    expect(
      mealSlotsSchema.safeParse(MEAL_SLOT_PRESETS.ramadan.slots).success,
    ).toBe(true);
  });
  it("rejects empty, >6, duplicate keys and bad keys", () => {
    expect(mealSlotsSchema.safeParse([]).success).toBe(false);
    const seven = Array.from({ length: 7 }, (_, i) => ({
      key: `slot_${i}`, label: "স্লট", defaultCount: 1,
    }));
    expect(mealSlotsSchema.safeParse(seven).success).toBe(false);
    expect(
      mealSlotsSchema.safeParse([
        { key: "lunch", label: "দুপুর", defaultCount: 1 },
        { key: "lunch", label: "আবার", defaultCount: 1 },
      ]).success,
    ).toBe(false);
    expect(
      mealSlotsSchema.safeParse([
        { key: "Bad Key!", label: "খারাপ", defaultCount: 1 },
      ]).success,
    ).toBe(false);
    expect(
      mealSlotsSchema.safeParse([
        { key: "lunch", label: "", defaultCount: 1 },
      ]).success,
    ).toBe(false);
  });
});

describe("MealEntry totalMeals with custom slots", () => {
  it("ramadan customSlots sum + legacy mirror", async () => {
    const entry = new MealEntry({
      messId: oid(), monthId: oid(), memberId: oid(),
      date: "2026-03-01",
      customSlots: { sehri: 1, iftar: 0.5, dinner: 1, guestMeals: 2 },
      updatedBy: oid(),
    });
    await entry.validate();
    expect(entry.totalMeals).toBe(4.5);
    expect(entry.dinner).toBe(1);
    expect(entry.guestMeals).toBe(2);
  });

  it("legacy entry unchanged", async () => {
    const entry = new MealEntry({
      messId: oid(), monthId: oid(), memberId: oid(),
      date: "2026-12-01",
      breakfast: 0.5, lunch: 1, dinner: 1, guestMeals: 0,
      updatedBy: oid(),
    });
    await entry.validate();
    expect(entry.totalMeals).toBe(2.5);
  });
});
