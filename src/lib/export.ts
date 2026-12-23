import { paisaToTaka } from "@/lib/money";
import type { MonthLedgerResult } from "@/services/accounting";

/**
 * Formula-safe CSV cell: neutralizes Excel/Sheets formula injection by
 * prefixing a leading apostrophe when the trimmed value starts with
 * =, +, -, @, tab or carriage return, then quotes and escapes.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const trimmed = raw.trimStart();
  const needsPrefix = /^[=+\-@\t\r]/.test(trimmed);
  const safe = needsPrefix ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

const taka2 = (paisa: number) => paisaToTaka(paisa).toFixed(2);

export function buildMonthlySummaryCsv(params: {
  messName: string;
  monthKey: string;
  monthLabel: string;
  ledger: MonthLedgerResult;
}): string {
  const { messName, monthKey, monthLabel, ledger } = params;
  const row = (cells: unknown[]) => cells.map(sanitizeCsvCell).join(",");
  const lines: string[] = [
    row([`${messName} — ${monthLabel} (${monthKey}) মাসের হিসাব`]),
    row(["Meal Rate (টাকা/মিল)", (ledger.mealRatePaisa / 100).toFixed(2)]),
    row(["মোট মিল", ledger.totalMeals]),
    row(["বাজার খরচ (টাকা)", taka2(ledger.foodCostPaisa)]),
    row(["Utility বিল (টাকা)", taka2(ledger.utilityTotalPaisa)]),
    row(["অন্যান্য খরচ (টাকা)", taka2(ledger.otherCostPaisa)]),
    "",
    row([
      "সদস্য",
      "ওপেনিং (টাকা)",
      "মিল",
      "খাবার (টাকা)",
      "ইউটিলিটি (টাকা)",
      "অন্যান্য (টাকা)",
      "মোট ক্রেডিট (টাকা)",
      "ব্যালেন্স (টাকা)",
    ]),
    ...ledger.members.map((m) =>
      row([
        m.displayName ?? m.memberId,
        taka2(m.openingBalancePaisa),
        m.meals,
        taka2(m.foodCostPaisa),
        taka2(m.utilitySharePaisa),
        taka2(m.otherSharePaisa),
        taka2(m.totalCreditPaisa),
        taka2(m.balancePaisa),
      ]),
    ),
    "",
    row(["হাতে নগদ (Mess Fund) (টাকা)", taka2(ledger.cashInHandPaisa)]),
    row(["দোকানে বাকি (টাকা)", taka2(ledger.bakiDuePaisa)]),
    row([
      "Reconciliation Delta (টাকা)",
      taka2(ledger.reconciliationDeltaPaisa),
    ]),
  ];
  return `\ufeff${lines.join("\r\n")}\r\n`;
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
