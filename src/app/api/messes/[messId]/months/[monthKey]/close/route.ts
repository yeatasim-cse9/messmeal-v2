import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { getNextMonthKey } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { closeMonthSchema } from "@/lib/validators/month-close";
import { Month } from "@/models/Month";
import { getMonthSummary } from "@/services/month-summary.service";
import {
  assertCanCloseMonth,
  buildCarryForwardBalances,
} from "@/services/month-close";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager"], req);
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const body = closeMonthSchema.parse(await req.json().catch(() => ({})));
    const nextMonthKey = getNextMonthKey(monthKey);

    const carriedCount = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      const summary = await getMonthSummary(messId, monthKey, session);
      const { ledger } = summary;
      assertCanCloseMonth({
        monthStatus: month.status,
        pendingDepositsPaisa: ledger.pendingDepositsPaisa,
        bakiDuePaisa: ledger.bakiDuePaisa,
        acknowledgeBaki: body.acknowledgeBaki,
        foodCostPaisa: ledger.foodCostPaisa,
        totalMeals: ledger.totalMeals,
        reconciliationDeltaPaisa: ledger.reconciliationDeltaPaisa,
        pendingExpensesPaisa: summary.pendingExpensesPaisa,
      });

      month.status = "locked";
      month.closedAt = new Date();
      month.closedBy = user._id;
      month.version += 1;
      await month.save({ session });

      let carried = 0;
      if (body.carryForward) {
        const nextMonth = await getOrCreateMonth(messId, nextMonthKey, session);
        if (nextMonth.status === "locked") {
          throw new AppError(
            409,
            "NEXT_MONTH_LOCKED",
            "পরবর্তী মাসটি ইতিমধ্যেই লক করা আছে",
          );
        }
        const balances = buildCarryForwardBalances(ledger.members);
        nextMonth.openingBalances = balances.map((b) => ({
          memberId: new mongoose.Types.ObjectId(b.memberId),
          amountPaisa: b.amountPaisa,
        }));
        nextMonth.carryForwardSourceMonthKey = monthKey;
        nextMonth.version += 1;
        await nextMonth.save({ session });
        carried = balances.length;
      } else {
        const nextMonth = await Month.findOne({
          messId,
          monthKey: nextMonthKey,
        }).session(session);
        if (nextMonth && nextMonth.carryForwardSourceMonthKey === monthKey) {
          if (nextMonth.status === "locked") {
            throw new AppError(
              409,
              "NEXT_MONTH_LOCKED",
              "পরবর্তী মাসটি ইতিমধ্যেই লক করা আছে",
            );
          }
          nextMonth.openingBalances = [];
          nextMonth.carryForwardSourceMonthKey = null;
          nextMonth.version += 1;
          await nextMonth.save({ session });
        }
      }

      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "MONTH_CLOSED",
          entityType: "Month",
          entityId: month._id,
          after: {
            monthKey,
            carryForward: body.carryForward,
            nextMonthKey: body.carryForward ? nextMonthKey : null,
            carriedCount: carried,
            mealRatePaisa: Math.round(ledger.mealRatePaisa),
            totalMeals: ledger.totalMeals,
            cashInHandPaisa: ledger.cashInHandPaisa,
            bakiDuePaisa: ledger.bakiDuePaisa,
            totalDepositsPaisa: ledger.totalDepositsPaisa,
          },
        },
        session,
      );
      return carried;
    });

    return NextResponse.json({
      ok: true,
      closedMonthKey: monthKey,
      nextMonthKey: body.carryForward ? nextMonthKey : null,
      carriedCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
