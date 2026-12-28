import { AppError } from "@/lib/errors";
import type { MemberLedgerRow } from "./accounting";

export function assertCanCloseMonth(params: {
  monthStatus: string;
  pendingDepositsPaisa: number;
  bakiDuePaisa: number;
  acknowledgeBaki: boolean;
  foodCostPaisa: number;
  totalMeals: number;
  reconciliationDeltaPaisa: number;
  pendingExpensesPaisa?: number;
}): void {
  if (params.foodCostPaisa > 0 && params.totalMeals === 0) {
    throw new AppError(
      400,
      "ZERO_MEALS_WITH_BAZAAR",
      "বাজার খরচ আছে কিন্তু কোনো মিল রেকর্ড করা হয়নি — মিল এন্ট্রি দিন অথবা বাজার খরচ ঠিক করে তারপর মাস ক্লোজ করুন",
    );
  }
  if (params.reconciliationDeltaPaisa !== 0) {
    throw new AppError(
      409,
      "RECONCILIATION_MISMATCH",
      "হিসাবে অসামঞ্জস্য রয়েছে — সব এন্ট্রি যাচাই করে তারপর মাস ক্লোজ করুন",
    );
  }
  if (params.monthStatus === "locked") {
    throw new AppError(409, "ALREADY_LOCKED", "এই মাস ইতিমধ্যেই লক করা আছে");
  }
  if (params.pendingDepositsPaisa > 0) {
    throw new AppError(
      409,
      "PENDING_DEPOSITS_EXIST",
      "মাস ক্লোজ করার আগে সব পেন্ডিং জমা Verify বা Reject করুন",
    );
  }
  if ((params.pendingExpensesPaisa ?? 0) > 0) {
    throw new AppError(
      409,
      "PENDING_EXPENSES_EXIST",
      "মাস ক্লোজ করার আগে সব পেন্ডিং বাজার খরচ যাচাই বা বাতিল করুন",
    );
  }
  if (params.bakiDuePaisa > 0 && !params.acknowledgeBaki) {
    throw new AppError(
      409,
      "UNPAID_BAKI_WARNING",
      "দোকানে বাকি রয়েছে — নিশ্চিত হয়ে আবার চেষ্টা করুন",
    );
  }
}

/** Non-zero member balances become next month's signed opening balances. */
export function buildCarryForwardBalances(
  rows: MemberLedgerRow[],
): Array<{ memberId: string; amountPaisa: number }> {
  return rows
    .filter((r) => r.balancePaisa !== 0)
    .map((r) => ({ memberId: r.memberId, amountPaisa: r.balancePaisa }));
}

export function assertCanReopenMonth(params: {
  monthStatus: string;
  nextMonthStatus?: string | null;
}): void {
  if (params.monthStatus !== "locked") {
    throw new AppError(409, "NOT_LOCKED", "মাসটি লক করা নেই");
  }
  if (params.nextMonthStatus === "locked") {
    throw new AppError(
      409,
      "NEXT_MONTH_LOCKED",
      "পরবর্তী মাস ইতিমধ্যেই লক করা আছে — আগে পরবর্তী মাস Reopen করুন",
    );
  }
}
