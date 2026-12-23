import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { canMemberSelfEditMeal, selfMealSchema } from "@/lib/validators/meal";
import { MealEntry } from "@/models/MealEntry";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    // Any active role; the entry is always the caller's own membership.
    const { user, mess, membership } = await requireMessAccess(messId, undefined, req);
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const body = selfMealSchema.parse(await req.json());
    if (!body.date.startsWith(`${monthKey}-`)) {
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    }
    if (membership.role === "member") {
      const check = canMemberSelfEditMeal(body.date, mess.mealCutoffHour);
      if (!check.allowed) {
        throw new AppError(403, "CUTOFF_PASSED", check.reason ?? "মিল পরিবর্তনের সময় শেষ");
      }
    }

    const entry = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);

      const before = await MealEntry.findOne({
        messId,
        monthId: month._id,
        memberId: membership._id,
        date: body.date,
      }).session(session);

      const totalMeals = Number(
        (body.breakfast + body.lunch + body.dinner + body.guestMeals).toFixed(2),
      );
      const updated = await MealEntry.findOneAndUpdate(
        { messId, monthId: month._id, memberId: membership._id, date: body.date },
        {
          $set: {
            breakfast: body.breakfast,
            lunch: body.lunch,
            dinner: body.dinner,
            guestMeals: body.guestMeals,
            totalMeals,
            updatedBy: user._id,
          },
          $setOnInsert: {
            messId,
            monthId: month._id,
            memberId: membership._id,
            date: body.date,
          },
        },
        { upsert: true, new: true, session },
      );
      if (!updated) throw new Error("meal upsert failed");

      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "MEAL_SELF_UPDATED",
          entityType: "MealEntry",
          entityId: updated._id,
          before: before
            ? {
                date: before.date,
                breakfast: before.breakfast,
                lunch: before.lunch,
                dinner: before.dinner,
                guestMeals: before.guestMeals,
                totalMeals: before.totalMeals,
              }
            : null,
          after: { ...body, totalMeals },
        },
        session,
      );
      return updated;
    });

    return NextResponse.json({
      ok: true,
      entry: {
        id: String(entry._id),
        memberId: String(entry.memberId),
        date: entry.date,
        breakfast: entry.breakfast,
        lunch: entry.lunch,
        dinner: entry.dinner,
        guestMeals: entry.guestMeals,
        totalMeals: entry.totalMeals,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
