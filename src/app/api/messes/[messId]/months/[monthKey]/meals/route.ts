import { NextResponse } from "next/server";
import { AppError, handleApiError } from "@/lib/errors";
import { requireMessAccess } from "@/lib/rbac";
import { MealEntry } from "@/models/MealEntry";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { ISO_DATE_REGEX, MONTH_KEY_REGEX } from "@/types/domain";
import { extractEntrySlots, resolveMessMealSlots } from "@/lib/meal-slots";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

const round2 = (n: number) => Number(n.toFixed(2));

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { mess, membership } = await requireMessAccess(messId, undefined, req);
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const dateFilter = new URL(req.url).searchParams.get("date");
    if (dateFilter && !ISO_DATE_REGEX.test(dateFilter)) {
      throw new AppError(400, "INVALID_DATE", "তারিখের ফরম্যাট সঠিক নয় (YYYY-MM-DD)");
    }

    // Read-only: a missing Month is never created by GET.
    const month = await Month.findOne({ messId, monthKey }).lean();
    const snapshotIds = month ? month.memberIds.map(String) : [];

    const [memberships, rawEntries] = await Promise.all([
      MessMembership.find({
        messId,
        $or: [
          { status: "active" },
          ...(snapshotIds.length ? [{ _id: { $in: snapshotIds } }] : []),
        ],
      })
        .sort({ status: 1, joinedAt: 1 })
        .lean(),
      month
        ? MealEntry.find({
            messId,
            monthId: month._id,
            ...(dateFilter ? { date: dateFilter } : {}),
          })
            .sort({ date: 1, memberId: 1 })
            .lean()
        : Promise.resolve([]),
    ]);

    const mealSlots = resolveMessMealSlots(mess.mealSlots);
    // Chronological (oldest → newest) running totals.
    let running = 0;
    const dateTotalsMap = new Map<string, number>();
    const memberTotals: Record<
      string,
      { breakfast: number; lunch: number; dinner: number; guestMeals: number; totalMeals: number; slots: Record<string, number> }
    > = {};
    const entries = rawEntries.map((e) => {
      running = round2(running + e.totalMeals);
      dateTotalsMap.set(e.date, round2((dateTotalsMap.get(e.date) ?? 0) + e.totalMeals));
      const key = String(e.memberId);
      const t = (memberTotals[key] ??= {
        breakfast: 0, lunch: 0, dinner: 0, guestMeals: 0, totalMeals: 0, slots: {},
      });
      const entrySlots = extractEntrySlots(e, mealSlots);
      for (const [k, v] of Object.entries(entrySlots)) {
        t.slots[k] = round2((t.slots[k] ?? 0) + v);
      }
      t.breakfast = round2(t.breakfast + e.breakfast);
      t.lunch = round2(t.lunch + e.lunch);
      t.dinner = round2(t.dinner + e.dinner);
      t.guestMeals = round2(t.guestMeals + e.guestMeals);
      t.totalMeals = round2(t.totalMeals + e.totalMeals);
      return {
        id: String(e._id),
        memberId: key,
        date: e.date,
        breakfast: e.breakfast,
        lunch: e.lunch,
        dinner: e.dinner,
        guestMeals: e.guestMeals,
        slots: entrySlots,
        totalMeals: e.totalMeals,
        runningTotalMeals: running,
      };
    });

    let dateRunning = 0;
    const dateTotals = [...dateTotalsMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, totalMeals]) => {
        dateRunning = round2(dateRunning + totalMeals);
        return { date, totalMeals, runningTotalMeals: dateRunning };
      });

    return NextResponse.json({
      monthStatus: month?.status ?? "open",
      mealCutoffHour: mess.mealCutoffHour,
      mealSlots,
      myMembershipId: String(membership._id),
      myRole: membership.role,
      members: memberships.map((m) => ({
        id: String(m._id),
        displayName: m.displayName,
        role: m.role,
        status: m.status,
      })),
      entries,
      memberTotals,
      dateTotals,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
