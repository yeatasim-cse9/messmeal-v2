/** Cumulative verified-deposit total through each date (Task 30 bug fix).
 *  Input may be any order / include pending+rejected; only verified count. */
export function verifiedRunningTotalsByDate(
  deposits: readonly { date: string; status: string; amountPaisa: number }[],
): Map<string, number> {
  const byDate = new Map<string, number>();
  for (const d of deposits) {
    // Key every date so pending/rejected-only groups carry the cumulative
    // verified total forward instead of falling back to 0.
    if (!byDate.has(d.date)) byDate.set(d.date, 0);
    if (d.status === "verified") {
      byDate.set(d.date, byDate.get(d.date)! + d.amountPaisa);
    }
  }
  const out = new Map<string, number>();
  let running = 0;
  for (const date of [...byDate.keys()].sort()) {
    running += byDate.get(date)!;
    out.set(date, running);
  }
  return out;
}
