import { AppError } from "@/lib/errors";
import type { MemberLedgerRow } from "./accounting";

export function assertCanCloseMonth(params: {
  monthStatus: string;
  pendingDepositsPaisa: number;
  bakiDuePaisa: number;
  acknowledgeBaki: boolean;
}): void {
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
