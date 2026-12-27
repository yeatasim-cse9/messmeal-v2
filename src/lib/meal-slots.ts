/**
 * Customizable meal slots (Task 34). Pure + client-safe: no DB imports.
 *
 * Backward compatibility contract:
 * - A mess with no `mealSlots` configured resolves to the `regular`
 *   preset (সকাল/দুপুর/রাত/গেস্ট), exactly the legacy behaviour.
 * - Historical entries without `customSlots` read their legacy
 *   breakfast/lunch/dinner/guestMeals fields.
 * - Accounting only ever reads `MealEntry.totalMeals`, which is the
 *   sum of whichever slots were recorded — config changes never
 *   rewrite history.
 */

export interface MealSlotConfig {
  key: string;
  label: string;
  defaultCount: number;
  max?: number;
}

export type MealSlotPresetKey = "regular" | "ramadan" | "two_meal";

export const MEAL_SLOT_PRESETS: Record<
  MealSlotPresetKey,
  { label: string; slots: MealSlotConfig[] }
> = {
  regular: {
    label: "সাধারণ মোড",
    slots: [
      { key: "breakfast", label: "সকাল", defaultCount: 0.25, max: 5 },
      { key: "lunch", label: "দুপুর", defaultCount: 1, max: 5 },
      { key: "dinner", label: "রাত", defaultCount: 1, max: 5 },
      { key: "guestMeals", label: "গেস্ট", defaultCount: 0, max: 20 },
    ],
  },
  ramadan: {
    label: "রমজান মোড 🌙",
    slots: [
      { key: "sehri", label: "সেহরি", defaultCount: 1, max: 5 },
      { key: "iftar", label: "ইফতার", defaultCount: 0.5, max: 5 },
      { key: "dinner", label: "রাত", defaultCount: 1, max: 5 },
      { key: "guestMeals", label: "গেস্ট", defaultCount: 0, max: 20 },
    ],
  },
  two_meal: {
    label: "দুই বেলা মোড",
    slots: [
      { key: "lunch", label: "দুপুর", defaultCount: 1, max: 5 },
      { key: "dinner", label: "রাত", defaultCount: 1, max: 5 },
      { key: "guestMeals", label: "গেস্ট", defaultCount: 0, max: 20 },
    ],
  },
};

export const LEGACY_MEAL_KEYS = [
  "breakfast",
  "lunch",
  "dinner",
  "guestMeals",
] as const;

export type LegacyMealKey = (typeof LEGACY_MEAL_KEYS)[number];

const cloneSlots = (slots: MealSlotConfig[]): MealSlotConfig[] =>
  slots.map((s) => ({ ...s }));

/** Configured slots, or the regular preset when unset/empty/invalid. */
export function resolveMessMealSlots(
  slots?: MealSlotConfig[] | null,
): MealSlotConfig[] {
  if (!Array.isArray(slots) || slots.length === 0) {
    return cloneSlots(MEAL_SLOT_PRESETS.regular.slots);
  }
  const seen = new Set<string>();
  const clean: MealSlotConfig[] = [];
  for (const s of slots.slice(0, 6)) {
    if (!s || typeof s.key !== "string" || !s.key || seen.has(s.key)) continue;
    seen.add(s.key);
    clean.push({
      key: s.key,
      label: typeof s.label === "string" && s.label.trim() ? s.label : s.key,
      defaultCount:
        typeof s.defaultCount === "number" && Number.isFinite(s.defaultCount)
          ? Math.min(5, Math.max(0, s.defaultCount))
          : 0,
      max:
        typeof s.max === "number" && Number.isFinite(s.max)
          ? Math.min(20, Math.max(1, s.max))
          : 5,
    });
  }
  return clean.length ? clean : cloneSlots(MEAL_SLOT_PRESETS.regular.slots);
}

export interface MealEntryLike {
  breakfast?: number | null;
  lunch?: number | null;
  dinner?: number | null;
  guestMeals?: number | null;
  customSlots?:
    | Map<string, number>
    | Record<string, number>
    | null
    | undefined;
}

function customToRecord(
  custom: MealEntryLike["customSlots"],
): Record<string, number> {
  if (!custom) return {};
  if (custom instanceof Map) return Object.fromEntries(custom.entries());
  // Mongoose Map subdocuments expose toObject(); lean() gives a plain object.
  const maybe = custom as { toObject?: () => Record<string, number> };
  if (typeof maybe.toObject === "function") {
    try {
      return maybe.toObject() ?? {};
    } catch {
      return {};
    }
  }
  return { ...custom };
}

/**
 * Slot values for one entry against the mess's current config.
 * Configured keys come from customSlots when present, else the legacy
 * field of the same key, else 0. Extra historical custom keys (recorded
 * under a previous config) are preserved so totals stay explainable.
 */
export function extractEntrySlots(
  entry: MealEntryLike,
  configuredSlots: MealSlotConfig[],
): Record<string, number> {
  const custom = customToRecord(entry.customSlots);
  const hasCustom = Object.keys(custom).length > 0;
  const out: Record<string, number> = {};
  for (const slot of configuredSlots) {
    if (hasCustom && typeof custom[slot.key] === "number") {
      out[slot.key] = custom[slot.key] as number;
    } else if (
      (LEGACY_MEAL_KEYS as readonly string[]).includes(slot.key) &&
      typeof entry[slot.key as LegacyMealKey] === "number"
    ) {
      out[slot.key] = entry[slot.key as LegacyMealKey] as number;
    } else {
      out[slot.key] = 0;
    }
  }
  for (const [key, value] of Object.entries(custom)) {
    if (!(key in out) && typeof value === "number") out[key] = value;
  }
  return out;
}

/** Sum of slot values, cleanly rounded to 2 decimals. */
export function sumMealSlots(slots: Record<string, number>): number {
  const total = Object.values(slots).reduce(
    (s, v) => s + (typeof v === "number" && Number.isFinite(v) ? v : 0),
    0,
  );
  return Number(total.toFixed(2));
}

/** Legacy mirror fields for a slot record (absent keys become 0). */
export function legacyFieldsFromSlots(slots: Record<string, number>): {
  breakfast: number;
  lunch: number;
  dinner: number;
  guestMeals: number;
} {
  return {
    breakfast: slots.breakfast ?? 0,
    lunch: slots.lunch ?? 0,
    dinner: slots.dinner ?? 0,
    guestMeals: slots.guestMeals ?? 0,
  };
}

/**
 * Validate + normalize an incoming slot payload against the mess config.
 * Accepts either the new `slots` record or legacy count fields.
 * Throws Error with a Bengali message on any invalid value.
 */
export function normalizeMealSlotPayload(
  input: {
    slots?: Record<string, number> | null;
    breakfast?: number;
    lunch?: number;
    dinner?: number;
    guestMeals?: number;
  },
  configuredSlots: MealSlotConfig[],
): Record<string, number> {
  const configured = resolveMessMealSlots(configuredSlots);
  const byKey = new Map(configured.map((s) => [s.key, s]));
  const out: Record<string, number> = {};

  const check = (key: string, value: unknown, max: number) => {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > max ||
      Math.round(value * 4) !== value * 4
    ) {
      throw new Error("মিলের পরিমাণ ০.২৫-এর গুণিতক ও সীমার মধ্যে হতে হবে");
    }
    out[key] = value;
  };

  if (input.slots && typeof input.slots === "object") {
    for (const [key, value] of Object.entries(input.slots)) {
      const slot = byKey.get(key);
      if (!slot) throw new Error("অজানা মিল স্লট পাঠানো হয়েছে");
      check(key, value, slot.max ?? 5);
    }
    for (const slot of configured) out[slot.key] ??= 0;
    return out;
  }

  // Legacy payload: map onto configured keys of the same name.
  for (const slot of configured) {
    const legacy = (LEGACY_MEAL_KEYS as readonly string[]).includes(slot.key)
      ? input[slot.key as LegacyMealKey]
      : undefined;
    check(slot.key, legacy ?? 0, slot.max ?? 5);
  }
  return out;
}
