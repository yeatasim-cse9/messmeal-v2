/**
 * Money helpers. All monetary values in the system are integer paisa
 * (1 BDT = 100 paisa); floats only appear at display boundaries.
 */

export function takaToPaisa(taka: number): number {
  if (!Number.isFinite(taka)) {
    throw new Error("takaToPaisa: amount must be a finite number");
  }
  return Math.round(taka * 100);
}

export function paisaToTaka(paisa: number): number {
  return paisa / 100;
}

export interface FormatBDTOptions {
  /** Fraction digits. Defaults to 0 for whole taka, otherwise 2. */
  decimals?: 0 | 2;
  /** Prefix positive amounts with "+". Negatives always get "-". */
  signed?: boolean;
}

/** e.g. formatBDT(12500000) -> "৳1,25,000", formatBDT(5425) -> "৳54.25" */
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function toBnDigitsLocal(v: string): string { return v.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]!); }
export function formatBDT(paisa: number, opts: FormatBDTOptions = {}): string {
  const decimals = opts.decimals ?? (paisa % 100 === 0 ? 0 : 2);
  const sign = paisa < 0 ? "-" : opts.signed && paisa > 0 ? "+" : "";
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(paisa) / 100);
  return `${sign}৳${toBnDigitsLocal(formatted)}`;
}

function dedupeKeys(keys: string[]): string[] {
  return [...new Set(keys)];
}

/**
 * Deterministic Largest Remainder allocation: shares always sum to exactly
 * `totalPaisa` (zero-paisa drift). Remainder paisa go to the largest
 * fractional parts; ties break by key order.
 */
export function allocateProportionalPaisa(
  totalPaisa: number,
  weights: Array<{ key: string; weight: number }>,
): Record<string, number> {
  const order: string[] = [];
  const weightByKey = new Map<string, number>();
  for (const { key, weight } of weights) {
    if (!weightByKey.has(key)) order.push(key);
    const w = Number.isFinite(weight) && weight > 0 ? weight : 0;
    weightByKey.set(key, (weightByKey.get(key) ?? 0) + w);
  }

  const result: Record<string, number> = {};
  const totalWeight = order.reduce((sum, k) => sum + (weightByKey.get(k) ?? 0), 0);
  if (order.length === 0 || totalWeight <= 0) {
    for (const key of order) result[key] = 0;
    return result;
  }

  const sign = totalPaisa < 0 ? -1 : 1;
  const total = Math.abs(Math.round(totalPaisa));

  const shares = order.map((key, index) => {
    const exact = (total * (weightByKey.get(key) ?? 0)) / totalWeight;
    // Epsilon guards float dust like 3333.9999999995 for an exact integer.
    const floored = Math.floor(exact + 1e-9);
    return { key, index, floored, frac: exact - floored };
  });

  let leftover = total - shares.reduce((sum, s) => sum + s.floored, 0);
  const ranked = [...shares].sort(
    (a, b) => b.frac - a.frac || a.index - b.index,
  );
  for (const share of ranked) {
    if (leftover <= 0) break;
    // Zero-weight keys never receive a remainder paisa.
    if ((weightByKey.get(share.key) ?? 0) <= 0) continue;
    share.floored += 1;
    leftover -= 1;
  }

  for (const share of shares) result[share.key] = sign * share.floored;
  return result;
}

/** Equal split via Largest Remainder; sum === totalPaisa exactly. */
export function allocateEqualPaisa(
  totalPaisa: number,
  keys: string[],
): Record<string, number> {
  return allocateProportionalPaisa(
    totalPaisa,
    dedupeKeys(keys).map((key) => ({ key, weight: 1 })),
  );
}
