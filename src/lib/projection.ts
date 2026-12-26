export interface MemberMonthProjection {
  elapsedDays: number;
  remainingDays: number;
  dailyAvgMeals: number;
  projectedAdditionalFoodCostPaisa: number;
  projectedEndBalancePaisa: number;
}

/**
 * Pure month-end projection of remaining meal/food cost only.
 * Fixed utility bills are never multiplied. Returns null unless the
 * month is the current, open month with enough elapsed data.
 */
export function calculateMemberMonthProjection(params: {
  monthKey: string;
  monthStatus: "open" | "locked" | string;
  todayIso: string;
  memberMeals: number;
  mealRatePaisa: number;
  memberCurrentBalancePaisa: number;
}): MemberMonthProjection | null {
  const { monthKey, monthStatus, todayIso } = params;
  if (monthStatus !== "open") return null;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return null;
  if (todayIso.slice(0, 7) !== monthKey) return null;
  if (!(params.mealRatePaisa > 0) || !(params.memberMeals > 0)) return null;

  const [year, month, day] = todayIso.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const elapsedDays = day;
  const remainingDays = daysInMonth - elapsedDays;
  if (elapsedDays < 3 || remainingDays <= 0) return null;

  const dailyAvgMeals = params.memberMeals / elapsedDays;
  const projectedRemainingMeals = dailyAvgMeals * remainingDays;
  const projectedAdditionalFoodCostPaisa = Math.round(
    projectedRemainingMeals * params.mealRatePaisa,
  );
  return {
    elapsedDays,
    remainingDays,
    dailyAvgMeals,
    projectedAdditionalFoodCostPaisa,
    projectedEndBalancePaisa:
      params.memberCurrentBalancePaisa - projectedAdditionalFoodCostPaisa,
  };
}
