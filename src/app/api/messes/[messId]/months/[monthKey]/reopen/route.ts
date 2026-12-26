import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { getNextMonthKey } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { requireMessAccess } from "@/lib/rbac";
import { reopenMonthSchema } from "@/lib/validators/month-close";
import { Month } from "@/models/Month";
import { assertCanReopenMonth } from "@/services/month-close";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager"], req);
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const { reason } = reopenMonthSchema.parse(await req.json().catch(() => ({})));

    const nextMonthKey = getNextMonthKey(monthKey);
    const clearedNextMonthCarryForward = await withMongoTransaction(
      async (session) => {
        const month = await Month.findOne({ messId, monthKey }).session(session);
        const nextMonth = await Month.findOne({
          messId,
          monthKey: nextMonthKey,
        }).session(session);
        assertCanReopenMonth({
          monthStatus: month?.status ?? "missing",
          nextMonthStatus: nextMonth?.status ?? null,
        });
        if (!month) throw new AppError(409, "NOT_LOCKED", "মাসটি লক করা নেই");
        let cleared = false;
        if (
          nextMonth &&
          (nextMonth.carryForwardSourceMonthKey === monthKey ||
            (nextMonth.carryForwardSourceMonthKey == null &&
              nextMonth.openingBalances.length > 0))
        ) {
          nextMonth.openingBalances = [];
          nextMonth.carryForwardSourceMonthKey = null;
          nextMonth.version += 1;
          await nextMonth.save({ session });
          cleared = true;
        }
        month.status = "open";
        month.closedAt = null;
        month.closedBy = null;
        month.version += 1;
        await month.save({ session });
        await writeAuditLog(
          {
            messId,
            monthId: month._id,
            actorUserId: user._id,
            action: "MONTH_REOPENED",
            entityType: "Month",
            entityId: month._id,
            after: {
              monthKey,
              reason,
              nextMonthKey,
              clearedNextMonthCarryForward: cleared,
            },
          },
          session,
        );
        return cleared;
      },
    );

    return NextResponse.json({
      ok: true,
      reopenedMonthKey: monthKey,
      clearedNextMonthCarryForward,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
