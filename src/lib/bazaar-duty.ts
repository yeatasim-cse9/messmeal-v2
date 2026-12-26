import { lastDayOfMonth } from "@/lib/date";

/** Pure helpers for বাজার ডিউটি auto-rotation. */

export interface DutyAssignment {
  date: string; // YYYY-MM-DD
  assignedMemberId: string;
}

/**
 * Dates of `monthKey` still needing a duty: from today when it is the
 * current month, from the 1st for a future month, none for a past month.
 * Dates already assigned are skipped.
 */
export function upcomingDutyDates(
  monthKey: string,
  todayIso: string,
  assignedDates: Iterable<string>,
): string[] {
  const currentMonth = todayIso.slice(0, 7);
  if (monthKey < currentMonth) return [];
  const start = monthKey === currentMonth ? todayIso : `${monthKey}-01`;
  const lastDay = Number(lastDayOfMonth(monthKey).slice(8, 10));
  const taken = new Set(assignedDates);
  const dates: string[] = [];
  for (let day = 1; day <= lastDay; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, "0")}`;
    if (date >= start && !taken.has(date)) dates.push(date);
  }
  return dates;
}

/**
 * Distribute the month's unassigned upcoming dates evenly among members:
 * each date goes to whoever currently has the fewest duties (existing
 * duties in the month count), ties break by member order. Final counts
 * therefore differ by at most the pre-existing imbalance.
 */
export function buildAutoRotation(params: {
  monthKey: string;
  todayIso: string;
  memberIds: string[];
  existingDuties: DutyAssignment[];
}): DutyAssignment[] {
  const { monthKey, todayIso, memberIds, existingDuties } = params;
  if (memberIds.length === 0) return [];
  const counts = new Map(memberIds.map((id) => [id, 0]));
  for (const duty of existingDuties) {
    if (counts.has(duty.assignedMemberId)) {
      counts.set(
        duty.assignedMemberId,
        (counts.get(duty.assignedMemberId) ?? 0) + 1,
      );
    }
  }
  const dates = upcomingDutyDates(
    monthKey,
    todayIso,
    existingDuties.map((d) => d.date),
  );
  return dates.map((date) => {
    let best = memberIds[0]!;
    for (const id of memberIds) {
      if ((counts.get(id) ?? 0) < (counts.get(best) ?? 0)) best = id;
    }
    counts.set(best, (counts.get(best) ?? 0) + 1);
    return { date, assignedMemberId: best };
  });
}
