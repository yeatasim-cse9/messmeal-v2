import { toBnDigits } from "@/lib/date";
import { formatBDT } from "@/lib/money";

export interface DailyMealsPoint {
  date: string;
  totalMeals: number;
}

/** Latest N days, sorted ascending by date. Safe on empty input. */
export function sliceRecentDailyMeals(
  dailyMeals: DailyMealsPoint[],
  limit = 14,
): DailyMealsPoint[] {
  if (!dailyMeals.length || limit <= 0) return [];
  const sorted = [...dailyMeals].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.slice(-limit);
}

export interface SettlementShareTransfer {
  from: string;
  to: string;
  amountPaisa: number;
  reason?: string;
}

export interface SettlementShareParams {
  messName: string;
  monthLabel: string;
  mealRatePaisa: number;
  totalMeals: number;
  cashInHandPaisa: number;
  bakiDuePaisa: number;
  transfers: SettlementShareTransfer[];
  mode: "fund" | "p2p";
}

/**
 * Clean, emoji-light Bengali settlement text ready to paste into the
 * mess WhatsApp/Messenger group.
 */
export function buildSettlementShareText(params: SettlementShareParams): string {
  const {
    messName,
    monthLabel,
    mealRatePaisa,
    totalMeals,
    cashInHandPaisa,
    bakiDuePaisa,
    transfers,
    mode,
  } = params;

  const lines: string[] = [
    `${messName} — ${monthLabel} মাসের হিসাব`,
    `Meal Rate: ${formatBDT(Math.round(mealRatePaisa), { decimals: 2 })} / মিল (মোট মিল: ${toBnDigits(totalMeals)})`,
    `হাতে নগদ (Mess Fund): ${formatBDT(cashInHandPaisa)}`,
    `দোকানে বাকি: ${formatBDT(bakiDuePaisa)}`,
    "",
    mode === "fund"
      ? "সেটেলমেন্ট (মেস ফান্ড ভিত্তিক):"
      : "সেটেলমেন্ট (সরাসরি P2P, ন্যূনতম লেনদেন):",
  ];

  if (transfers.length === 0) {
    lines.push("সবার হিসাব মিলে গেছে — কারো কিছু দেওয়ার নেই।");
  } else {
    transfers.forEach((t, i) => {
      const reason = t.reason ? ` (${t.reason})` : "";
      lines.push(
        `${i + 1}. ${t.from} → ${t.to}: ${formatBDT(t.amountPaisa)}${reason}`,
      );
    });
  }

  lines.push("", "— Messmeal থেকে তৈরি");
  return lines.join("\n");
}
