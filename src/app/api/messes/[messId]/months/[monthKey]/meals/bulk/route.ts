import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { bulkMealsSchema } from "@/lib/validators/meal";
import { MealEntry } from "@/models/MealEntry";
import { MessMembership } from "@/models/MessMembership";
import { MONTH_KEY_REGEX } from "@/types/domain";
import {
  legacyFieldsFromSlots,
  normalizeMealSlotPayload,
  resolveMessMealSlots,
  sumMealSlots,
} from "@/lib/meal-slots";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user, mess } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const body = bulkMealsSchema.parse(await req.json());
    const mealSlots = resolveMessMealSlots(mess.mealSlots);
    let normalized: Array<{ memberId: string; slots: Record<string, number> }>;
    try {
      normalized = body.entries.map((e) => ({
        memberId: e.memberId,
        slots: normalizeMealSlotPayload(e, mealSlots),
      }));
    } catch (e) {
      throw new AppError(400, "INVALID_MEAL_SLOTS", e instanceof Error ? e.message : "মিল স্লট সঠিক নয়");
    }
    if (!body.date.startsWith(`${monthKey}-`)) {
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    }

    const result = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);

      const memberIds = [...new Set(normalized.map((e) => e.memberId))];
      if (memberIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
      }
      const belonging = await MessMembership.find({
        _id: { $in: memberIds },
        messId,
      })
        .select("_id")
        .session(session);
      if (belonging.length !== memberIds.length) {
        throw new AppError(400, "MEMBER_NOT_IN_MESS", "কোনো সদস্য এই মেসের নন");
      }

      await MealEntry.bulkWrite(
        normalized.map((e) => ({
          updateOne: {
            filter: { messId, monthId: month._id, memberId: e.memberId, date: body.date },
            update: {
              $set: {
                ...legacyFieldsFromSlots(e.slots),
                customSlots: e.slots,
                totalMeals: sumMealSlots(e.slots),
                updatedBy: user._id,
              },
              $setOnInsert: { messId, monthId: month._id, memberId: e.memberId, date: body.date },
            },
            upsert: true,
          },
        })),
        { session },
      );

      const totalMealsForDate = Number(
        normalized.reduce((s, e) => s + sumMealSlots(e.slots), 0).toFixed(2),
      );
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "MEALS_BULK_UPDATED",
          entityType: "MealEntry",
          entityId: month._id,
          after: { date: body.date, updatedCount: normalized.length, totalMealsForDate },
        },
        session,
      );
      return { ok: true, date: body.date, updatedCount: normalized.length, mealSlots };
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
