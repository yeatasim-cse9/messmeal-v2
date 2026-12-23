/**
 * Pure integer-paisa accounting engine. Zero DB imports: the caller
 * (month-summary.service) maps Mongoose documents into LedgerInput.
 *
 * Reconciliation identity (exact to 1 paisa):
 *   totalMemberBalancePaisa === cashInHandPaisa - bakiDuePaisa
 * whenever the snapshot is non-empty and food cost is fully allocated
 * (totalMeals > 0 or foodCostPaisa === 0). This holds because every
 * paisa of expense/bill cost is allocated to some member as a debit,
 * and every credit (deposit, personal payment, opening balance) is
 * mirrored in the fund/baki position.
 */
import {
  allocateEqualPaisa,
  allocateProportionalPaisa,
} from "@/lib/money";
import type {
  BakiPaySource,
  DepositStatus,
  ExpenseCategory,
  ExpenseSource,
} from "@/types/domain";

export interface LedgerMealInput {
  memberId: string;
  date: string; // YYYY-MM-DD
  /** Either totalMeals, or the breakfast/lunch/dinner/guest breakdown. */
  totalMeals?: number;
  breakfast?: number;
  lunch?: number;
  dinner?: number;
  guestMeals?: number;
}

export interface LedgerExpenseInput {
  category: ExpenseCategory;
  source: ExpenseSource;
  paidByMemberId?: string | null;
  amountPaisa: number;
}

export interface LedgerBakiPaymentInput {
  paidFrom: BakiPaySource;
  paidByMemberId?: string | null;
  amountPaisa: number;
}

export interface LedgerBillInput {
  amountPaisa: number;
  /** Null/omitted = paid from Mess Fund. */
  paidByMemberId?: string | null;
  /** Empty/omitted = split among the month's snapshot members. */
  splitAmongMemberIds?: string[];
}

export interface LedgerDepositInput {
  memberId: string;
  amountPaisa: number;
  status: DepositStatus;
}

export interface LedgerInput {
  /** Month snapshot member ids (Month.memberIds). */
  members: string[];
  /** Optional display names by member id, for settlement labels. */
  memberNames?: Record<string, string>;
  openingBalances?: Array<{ memberId: string; amountPaisa: number }>;
  meals?: LedgerMealInput[];
  expenses?: LedgerExpenseInput[];
  bakiPayments?: LedgerBakiPaymentInput[];
  bills?: LedgerBillInput[];
  deposits?: LedgerDepositInput[];
}

export interface MemberLedgerRow {
  memberId: string;
  displayName: string | null;
  /** True if the member is in the month snapshot (vs historical-only). */
  inSnapshot: boolean;
  meals: number;
  openingBalancePaisa: number;
  depositPaisa: number;
  pendingDepositPaisa: number;
  personalPaidPaisa: number;
  billPaidPaisa: number;
  foodCostPaisa: number;
  utilitySharePaisa: number;
  otherSharePaisa: number;
  totalCreditPaisa: number;
  totalDebitPaisa: number;
  /** Positive = mess owes the member; negative = member owes the mess. */
  balancePaisa: number;
}

export interface MonthLedgerResult {
  members: MemberLedgerRow[];
  totalMeals: number;
  foodCostPaisa: number;
  otherCostPaisa: number;
  utilityTotalPaisa: number;
  /** Float paisa per meal, display only. */
  mealRatePaisa: number;
  totalDepositsPaisa: number;
  pendingDepositsPaisa: number;
  totalBakiCreatedPaisa: number;
  bakiPaidFromSharedPaisa: number;
  bakiPaidFromPersonalPaisa: number;
  bakiDuePaisa: number;
  openingFundPaisa: number;
  sharedExpenseOutPaisa: number;
  fundBillsOutPaisa: number;
  cashInHandPaisa: number;
  totalMemberBalancePaisa: number;
  reconciliationDeltaPaisa: number;
  dailyMeals: Array<{ date: string; totalMeals: number }>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function mealCount(meal: LedgerMealInput): number {
  if (typeof meal.totalMeals === "number") return meal.totalMeals;
  return (
    (meal.breakfast ?? 0) +
    (meal.lunch ?? 0) +
    (meal.dinner ?? 0) +
    (meal.guestMeals ?? 0)
  );
}

export function calculateMonthLedger(input: LedgerInput): MonthLedgerResult {
  const openingBalances = input.openingBalances ?? [];
  const meals = input.meals ?? [];
  const expenses = input.expenses ?? [];
  const bakiPayments = input.bakiPayments ?? [];
  const bills = input.bills ?? [];
  const deposits = input.deposits ?? [];

  const snapshotIds = [...new Set(input.members)];
  const snapshotSet = new Set(snapshotIds);

  // Member set: snapshot union anyone with activity, so historical/left
  // members are never silently dropped from the ledger.
  const memberIds: string[] = [...snapshotIds];
  const seen = new Set(memberIds);
  const addMember = (id?: string | null) => {
    if (id && !seen.has(id)) {
      seen.add(id);
      memberIds.push(id);
    }
  };
  for (const b of openingBalances) addMember(b.memberId);
  for (const m of meals) addMember(m.memberId);
  for (const e of expenses) addMember(e.paidByMemberId);
  for (const p of bakiPayments) addMember(p.paidByMemberId);
  for (const b of bills) {
    addMember(b.paidByMemberId);
    for (const id of b.splitAmongMemberIds ?? []) addMember(id);
  }
  for (const d of deposits) addMember(d.memberId);

  const zero = () => new Map<string, number>(memberIds.map((id) => [id, 0]));
  const add = (map: Map<string, number>, id: string, amount: number) =>
    map.set(id, (map.get(id) ?? 0) + amount);

  // Meals (rounded to 2dp to avoid float artifacts).
  const mealsByMember = zero();
  const mealsByDate = new Map<string, number>();
  for (const meal of meals) {
    const count = mealCount(meal);
    add(mealsByMember, meal.memberId, count);
    mealsByDate.set(meal.date, (mealsByDate.get(meal.date) ?? 0) + count);
  }
  for (const id of memberIds) {
    mealsByMember.set(id, round2(mealsByMember.get(id) ?? 0));
  }
  const totalMeals = round2(
    memberIds.reduce((sum, id) => sum + (mealsByMember.get(id) ?? 0), 0),
  );
  const dailyMeals = [...mealsByDate.entries()]
    .map(([date, total]) => ({ date, totalMeals: round2(total) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Cost totals.
  const foodCostPaisa = expenses
    .filter((e) => e.category === "bazaar")
    .reduce((sum, e) => sum + e.amountPaisa, 0);
  const otherCostPaisa = expenses
    .filter((e) => e.category === "other")
    .reduce((sum, e) => sum + e.amountPaisa, 0);
  const utilityTotalPaisa = bills.reduce((sum, b) => sum + b.amountPaisa, 0);
  const mealRatePaisa = totalMeals > 0 ? foodCostPaisa / totalMeals : 0;

  // Debits: food proportional to meals, other equal over snapshot,
  // each bill equal over its split subset (or snapshot).
  const foodShares = allocateProportionalPaisa(
    foodCostPaisa,
    memberIds.map((id) => ({ key: id, weight: mealsByMember.get(id) ?? 0 })),
  );
  const otherShares = allocateEqualPaisa(otherCostPaisa, snapshotIds);
  const utilityShares = zero();
  for (const bill of bills) {
    const split =
      bill.splitAmongMemberIds && bill.splitAmongMemberIds.length > 0
        ? bill.splitAmongMemberIds
        : snapshotIds;
    const shares = allocateEqualPaisa(bill.amountPaisa, split);
    for (const [id, share] of Object.entries(shares)) {
      add(utilityShares, id, share);
    }
  }

  // Credits.
  const openingByMember = zero();
  for (const b of openingBalances) add(openingByMember, b.memberId, b.amountPaisa);
  const openingFundPaisa = openingBalances.reduce(
    (sum, b) => sum + b.amountPaisa,
    0,
  );

  const depositByMember = zero();
  const pendingByMember = zero();
  let totalDepositsPaisa = 0;
  let pendingDepositsPaisa = 0;
  for (const d of deposits) {
    if (d.status === "verified") {
      add(depositByMember, d.memberId, d.amountPaisa);
      totalDepositsPaisa += d.amountPaisa;
    } else if (d.status === "pending") {
      add(pendingByMember, d.memberId, d.amountPaisa);
      pendingDepositsPaisa += d.amountPaisa;
    }
    // rejected deposits count nowhere.
  }

  const personalPaidByMember = zero();
  for (const e of expenses) {
    if (e.source === "personal" && e.paidByMemberId) {
      add(personalPaidByMember, e.paidByMemberId, e.amountPaisa);
    }
  }

  // Baki ledger.
  const totalBakiCreatedPaisa = expenses
    .filter((e) => e.source === "baki")
    .reduce((sum, e) => sum + e.amountPaisa, 0);
  let bakiPaidFromSharedPaisa = 0;
  let bakiPaidFromPersonalPaisa = 0;
  for (const p of bakiPayments) {
    if (p.paidFrom === "shared") {
      bakiPaidFromSharedPaisa += p.amountPaisa;
    } else {
      bakiPaidFromPersonalPaisa += p.amountPaisa;
      if (p.paidByMemberId) {
        add(personalPaidByMember, p.paidByMemberId, p.amountPaisa);
      }
    }
  }
  const bakiDuePaisa =
    totalBakiCreatedPaisa - bakiPaidFromSharedPaisa - bakiPaidFromPersonalPaisa;

  const billPaidByMember = zero();
  let fundBillsOutPaisa = 0;
  for (const bill of bills) {
    if (bill.paidByMemberId) {
      add(billPaidByMember, bill.paidByMemberId, bill.amountPaisa);
    } else {
      fundBillsOutPaisa += bill.amountPaisa;
    }
  }

  // Cash position: only shared expenses and fund-paid bills leave the
  // fund; personal payments and baki creation are not fund cash-out.
  const sharedExpenseOutPaisa = expenses
    .filter((e) => e.source === "shared")
    .reduce((sum, e) => sum + e.amountPaisa, 0);
  const cashInHandPaisa =
    openingFundPaisa +
    totalDepositsPaisa -
    sharedExpenseOutPaisa -
    fundBillsOutPaisa -
    bakiPaidFromSharedPaisa;

  const members: MemberLedgerRow[] = memberIds.map((memberId) => {
    const openingBalancePaisa = openingByMember.get(memberId) ?? 0;
    const depositPaisa = depositByMember.get(memberId) ?? 0;
    const personalPaidPaisa = personalPaidByMember.get(memberId) ?? 0;
    const billPaidPaisa = billPaidByMember.get(memberId) ?? 0;
    const memberFoodCostPaisa = foodShares[memberId] ?? 0;
    const utilitySharePaisa = utilityShares.get(memberId) ?? 0;
    const otherSharePaisa = otherShares[memberId] ?? 0;
    const totalCreditPaisa =
      openingBalancePaisa + depositPaisa + personalPaidPaisa + billPaidPaisa;
    const totalDebitPaisa =
      memberFoodCostPaisa + utilitySharePaisa + otherSharePaisa;
    return {
      memberId,
      displayName: input.memberNames?.[memberId] ?? null,
      inSnapshot: snapshotSet.has(memberId),
      meals: mealsByMember.get(memberId) ?? 0,
      openingBalancePaisa,
      depositPaisa,
      pendingDepositPaisa: pendingByMember.get(memberId) ?? 0,
      personalPaidPaisa,
      billPaidPaisa,
      foodCostPaisa: memberFoodCostPaisa,
      utilitySharePaisa,
      otherSharePaisa,
      totalCreditPaisa,
      totalDebitPaisa,
      balancePaisa: totalCreditPaisa - totalDebitPaisa,
    };
  });

  const totalMemberBalancePaisa = members.reduce(
    (sum, m) => sum + m.balancePaisa,
    0,
  );
  const reconciliationDeltaPaisa =
    totalMemberBalancePaisa - (cashInHandPaisa - bakiDuePaisa);

  return {
    members,
    totalMeals,
    foodCostPaisa,
    otherCostPaisa,
    utilityTotalPaisa,
    mealRatePaisa,
    totalDepositsPaisa,
    pendingDepositsPaisa,
    totalBakiCreatedPaisa,
    bakiPaidFromSharedPaisa,
    bakiPaidFromPersonalPaisa,
    bakiDuePaisa,
    openingFundPaisa,
    sharedExpenseOutPaisa,
    fundBillsOutPaisa,
    cashInHandPaisa,
    totalMemberBalancePaisa,
    reconciliationDeltaPaisa,
    dailyMeals,
  };
}
