/**
 * Pure settlement calculators over a MonthLedgerResult.
 *
 * Balance convention: positive balancePaisa = creditor (should receive),
 * negative = debtor (should pay). Virtual nodes make the graph sum to 0:
 *  - Mess Fund holds cashInHandPaisa, so it is a debtor of that amount
 *    (balance = -cashInHandPaisa; negative cash flips it to creditor).
 *  - The shop (দোকান) is owed bakiDuePaisa (balance = +bakiDuePaisa).
 * Since sum(member balances) = cashInHand - bakiDue, all nodes sum to 0.
 */
import type { MonthLedgerResult } from "./accounting";

export const MESS_FUND_ID = "MESS_FUND";
export const MESS_FUND_LABEL = "Mess Fund";
export const BAKI_SHOP_ID = "BAKI_SHOP";
export const BAKI_SHOP_LABEL = "দোকান (বাকি)";

export interface SettlementTransfer {
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
  amountPaisa: number;
}

const memberLabel = (m: MonthLedgerResult["members"][number]) =>
  m.displayName ?? m.memberId;

/** Everyone settles with the Mess Fund; fund then pays the baki shop. */
export function calculateFundSettlement(
  ledger: MonthLedgerResult,
): SettlementTransfer[] {
  const transfers: SettlementTransfer[] = [];
  for (const member of ledger.members) {
    if (member.balancePaisa > 0) {
      transfers.push({
        fromId: MESS_FUND_ID,
        fromLabel: MESS_FUND_LABEL,
        toId: member.memberId,
        toLabel: memberLabel(member),
        amountPaisa: member.balancePaisa,
      });
    } else if (member.balancePaisa < 0) {
      transfers.push({
        fromId: member.memberId,
        fromLabel: memberLabel(member),
        toId: MESS_FUND_ID,
        toLabel: MESS_FUND_LABEL,
        amountPaisa: -member.balancePaisa,
      });
    }
  }
  if (ledger.bakiDuePaisa > 0) {
    transfers.push({
      fromId: MESS_FUND_ID,
      fromLabel: MESS_FUND_LABEL,
      toId: BAKI_SHOP_ID,
      toLabel: BAKI_SHOP_LABEL,
      amountPaisa: ledger.bakiDuePaisa,
    });
  }
  return transfers;
}

interface Node {
  id: string;
  label: string;
  balancePaisa: number;
}

/**
 * Greedy debt minimization: repeatedly match the largest debtor with the
 * largest creditor. Produces at most N-1 transfers for N participants
 * (members + virtual fund/shop nodes with non-zero balance).
 */
export function calculateMinCashFlowSettlement(
  ledger: MonthLedgerResult,
): SettlementTransfer[] {
  const nodes: Node[] = ledger.members
    .filter((m) => m.balancePaisa !== 0)
    .map((m) => ({
      id: m.memberId,
      label: memberLabel(m),
      balancePaisa: m.balancePaisa,
    }));
  if (ledger.cashInHandPaisa !== 0) {
    nodes.push({
      id: MESS_FUND_ID,
      label: MESS_FUND_LABEL,
      balancePaisa: -ledger.cashInHandPaisa,
    });
  }
  if (ledger.bakiDuePaisa !== 0) {
    nodes.push({
      id: BAKI_SHOP_ID,
      label: BAKI_SHOP_LABEL,
      balancePaisa: ledger.bakiDuePaisa,
    });
  }

  const debtors = nodes
    .filter((n) => n.balancePaisa < 0)
    .sort((a, b) => a.balancePaisa - b.balancePaisa);
  const creditors = nodes
    .filter((n) => n.balancePaisa > 0)
    .sort((a, b) => b.balancePaisa - a.balancePaisa);

  const transfers: SettlementTransfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d]!;
    const creditor = creditors[c]!;
    const amount = Math.min(-debtor.balancePaisa, creditor.balancePaisa);
    if (amount > 0) {
      transfers.push({
        fromId: debtor.id,
        fromLabel: debtor.label,
        toId: creditor.id,
        toLabel: creditor.label,
        amountPaisa: amount,
      });
      debtor.balancePaisa += amount;
      creditor.balancePaisa -= amount;
    }
    if (debtor.balancePaisa === 0) d += 1;
    if (creditor.balancePaisa === 0) c += 1;
  }
  return transfers;
}
