import { toBnDigits } from "@/lib/date";
import { formatBDT } from "@/lib/money";

/**
 * Per-member হিসাবের বিস্তারিত রসিদ (breakdown receipt).
 * Pure formatting over the ledger row fields from
 * src/services/accounting.ts (MemberLedgerRow) — no accounting math here,
 * totals are only re-added for display lines and must match the ledger.
 */
export interface MemberBreakdownInput {
  displayName?: string | null;
  messName?: string | null;
  monthLabel?: string | null;
  meals: number;
  /** Float paisa per meal, display only (ledger.mealRatePaisa). */
  mealRatePaisa?: number;
  openingBalancePaisa: number;
  depositPaisa: number;
  pendingDepositPaisa?: number;
  personalPaidPaisa: number;
  billPaidPaisa: number;
  foodCostPaisa: number;
  utilitySharePaisa: number;
  otherSharePaisa: number;
  totalCreditPaisa: number;
  totalDebitPaisa: number;
  /** Positive = পাবেন, negative = দেবেন. */
  balancePaisa: number;
}

export type BreakdownLineKind = "credit" | "debit" | "total" | "info";

export interface MemberBreakdownLine {
  key: string;
  label: string;
  detail?: string;
  amountPaisa: number;
  kind: BreakdownLineKind;
}

export function balanceVerdictBn(balancePaisa: number): string {
  if (balancePaisa > 0) return "পাবেন";
  if (balancePaisa < 0) return "দেবেন";
  return "মিলে গেছে";
}

/** Ordered formula lines shared by the modal and the copy/WhatsApp text. */
export function buildMemberBreakdownLines(
  input: MemberBreakdownInput,
): MemberBreakdownLine[] {
  const lines: MemberBreakdownLine[] = [];

  lines.push({
    key: "opening",
    label: "আগের মাসের জের (ওপেনিং)",
    amountPaisa: input.openingBalancePaisa,
    kind: "credit",
  });
  lines.push({
    key: "deposit",
    label: "জমা দিয়েছেন",
    amountPaisa: input.depositPaisa,
    kind: "credit",
  });
  if (input.personalPaidPaisa !== 0) {
    lines.push({
      key: "personal",
      label: "নিজের পকেট থেকে বাজার/বাকি শোধ",
      amountPaisa: input.personalPaidPaisa,
      kind: "credit",
    });
  }
  if (input.billPaidPaisa !== 0) {
    lines.push({
      key: "billPaid",
      label: "নিজে পরিশোধ করা বিল",
      amountPaisa: input.billPaidPaisa,
      kind: "credit",
    });
  }
  lines.push({
    key: "totalCredit",
    label: "মোট জমা পক্ষ (ক্রেডিট)",
    amountPaisa: input.totalCreditPaisa,
    kind: "total",
  });

  const foodDetail =
    input.mealRatePaisa && input.mealRatePaisa > 0
      ? `${toBnDigits(input.meals)} মিল × ${formatBDT(Math.round(input.mealRatePaisa), { decimals: 2 })}/মিল`
      : `${toBnDigits(input.meals)} মিল`;
  lines.push({
    key: "food",
    label: "খাবারের ভাগ",
    detail: foodDetail,
    amountPaisa: input.foodCostPaisa,
    kind: "debit",
  });
  lines.push({
    key: "utility",
    label: "ইউটিলিটি বিলের ভাগ",
    amountPaisa: input.utilitySharePaisa,
    kind: "debit",
  });
  if (input.otherSharePaisa !== 0) {
    lines.push({
      key: "other",
      label: "অন্যান্য খরচের ভাগ",
      amountPaisa: input.otherSharePaisa,
      kind: "debit",
    });
  }
  lines.push({
    key: "totalDebit",
    label: "মোট খরচ পক্ষ (ডেবিট)",
    amountPaisa: input.totalDebitPaisa,
    kind: "total",
  });

  if (input.pendingDepositPaisa && input.pendingDepositPaisa > 0) {
    lines.push({
      key: "pending",
      label: "পেন্ডিং জমা (যাচাই বাকি, হিসাবে যোগ হয়নি)",
      amountPaisa: input.pendingDepositPaisa,
      kind: "info",
    });
  }
  return lines;
}

/** Bengali plain-text receipt, ready for WhatsApp / clipboard. */
export function formatMemberBreakdownText(
  input: MemberBreakdownInput,
): string {
  const name = input.displayName?.trim() || "সদস্য";
  const header = [input.messName?.trim(), input.monthLabel?.trim()]
    .filter(Boolean)
    .join(" · ");
  const out: string[] = [];
  if (header) out.push(header);
  out.push(`${name} — হিসাবের বিস্তারিত রসিদ`, "");

  for (const line of buildMemberBreakdownLines(input)) {
    const detail = line.detail ? ` (${line.detail})` : "";
    const prefix = line.kind === "total" ? "= " : line.kind === "debit" ? "− " : "+ ";
    out.push(
      `${line.kind === "info" ? "" : prefix}${line.label}${detail}: ${formatBDT(line.amountPaisa)}`,
    );
  }

  out.push(
    "",
    `নিট ব্যালেন্স: ${formatBDT(Math.abs(input.balancePaisa))} ${balanceVerdictBn(input.balancePaisa)}`,
    "(মোট জমা পক্ষ − মোট খরচ পক্ষ)",
    "",
    "— Messmeal থেকে তৈরি",
  );
  return out.join("\n");
}
