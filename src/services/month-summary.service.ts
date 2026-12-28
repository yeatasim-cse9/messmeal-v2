import "server-only";
import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { BakiPayment } from "@/models/BakiPayment";
import { Bill } from "@/models/Bill";
import { Deposit } from "@/models/Deposit";
import { Expense } from "@/models/Expense";
import { MealEntry } from "@/models/MealEntry";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import {
  calculateMonthLedger,
  type LedgerInput,
  type MonthLedgerResult,
} from "./accounting";
import {
  calculateFundSettlement,
  calculateMinCashFlowSettlement,
  type SettlementTransfer,
} from "./settlement";

export interface MonthSummary {
  messId: string;
  monthKey: string;
  month: { id: string | null; status: string; exists: boolean; settledTransferKeys: string[] };
  myMembershipId?: string;
  pendingExpensesCount: number;
  pendingExpensesPaisa: number;
  ledger: MonthLedgerResult;
  fundSettlement: SettlementTransfer[];
  minCashFlowSettlement: SettlementTransfer[];
}

/**
 * Read-only month summary. If the Month document does not exist yet,
 * falls back to currently active members with empty activity — a GET
 * never mutates (month creation happens on first write, Task 6+).
 */
export async function getMonthSummary(
  messId: string,
  monthKey: string,
  session?: ClientSession,
): Promise<MonthSummary> {
  await connectDB();

  const [month, memberships] = await Promise.all([
    Month.findOne({ messId, monthKey }).session(session ?? null).lean(),
    MessMembership.find({ messId }).select("_id displayName status").session(session ?? null).lean(),
  ]);

  const memberNames: Record<string, string> = {};
  for (const m of memberships) memberNames[String(m._id)] = m.displayName;

  const snapshotIds = month
    ? month.memberIds.map(String)
    : memberships.filter((m) => m.status === "active").map((m) => String(m._id));

  let input: LedgerInput = { members: snapshotIds, memberNames };
  let pendingExpensesCount = 0;
  let pendingExpensesPaisa = 0;

  if (month) {
    const monthId = month._id;
    const [meals, expenses, bakiPayments, bills, deposits] = await Promise.all([
      MealEntry.find({ messId, monthId }).session(session ?? null).lean(),
      Expense.find({
        messId,
        monthId,
        isDeleted: false,
        // Pending/rejected shopper submissions never enter the ledger.
        approvalStatus: { $nin: ["pending", "rejected"] },
      }).session(session ?? null).lean(),
      BakiPayment.find({ messId, monthId, isDeleted: false }).session(session ?? null).lean(),
      Bill.find({ messId, monthId, isDeleted: false }).session(session ?? null).lean(),
      Deposit.find({ messId, monthId, isDeleted: false }).session(session ?? null).lean(),
    ]);

    const pendingExpenses = await Expense.find({
      messId,
      monthId,
      isDeleted: false,
      approvalStatus: "pending",
    }).select("amountPaisa").session(session ?? null).lean();
    pendingExpensesCount = pendingExpenses.length;
    pendingExpensesPaisa = pendingExpenses.reduce((s, e) => s + e.amountPaisa, 0);

    input = {
      members: snapshotIds,
      memberNames,
      openingBalances: month.openingBalances.map((b) => ({
        memberId: String(b.memberId),
        amountPaisa: b.amountPaisa,
      })),
      meals: meals.map((m) => ({
        memberId: String(m.memberId),
        date: m.date,
        totalMeals: m.totalMeals,
      })),
      expenses: expenses.map((e) => ({
        category: e.category,
        source: e.source,
        paidByMemberId: e.paidByMemberId ? String(e.paidByMemberId) : null,
        amountPaisa: e.amountPaisa,
      })),
      bakiPayments: bakiPayments.map((p) => ({
        paidFrom: p.paidFrom,
        paidByMemberId: p.paidByMemberId ? String(p.paidByMemberId) : null,
        amountPaisa: p.amountPaisa,
      })),
      bills: bills.map((b) => ({
        amountPaisa: b.amountPaisa,
        paidByMemberId: b.paidByMemberId ? String(b.paidByMemberId) : null,
        splitAmongMemberIds: b.splitAmongMemberIds.map(String),
      })),
      deposits: deposits.map((d) => ({
        memberId: String(d.memberId),
        amountPaisa: d.amountPaisa,
        status: d.status,
      })),
    };
  }

  const ledger = calculateMonthLedger(input);
  return {
    messId,
    monthKey,
    month: {
      id: month ? String(month._id) : null,
      status: month?.status ?? "open",
      exists: Boolean(month),
      settledTransferKeys: month?.settledTransferKeys ?? [],
    },
    pendingExpensesCount,
    pendingExpensesPaisa,
    ledger,
    fundSettlement: calculateFundSettlement(ledger),
    minCashFlowSettlement: calculateMinCashFlowSettlement(ledger),
  };
}
