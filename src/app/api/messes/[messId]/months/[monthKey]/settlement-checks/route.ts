import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

const settlementCheckSchema = z.object({
  transferKey: z.string().min(3).max(200),
  settled: z.boolean(),
});

/**
 * Tick off settlement cash handovers. Works on BOTH open and locked
 * months so managers can mark transfers complete after month close.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    if (!MONTH_KEY_REGEX.test(monthKey))
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    const { transferKey, settled } = settlementCheckSchema.parse(
      await req.json(),
    );

    const settledTransferKeys = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      const updated = await Month.findOneAndUpdate(
        { _id: month._id, messId, monthKey },
        settled
          ? { $addToSet: { settledTransferKeys: transferKey } }
          : { $pull: { settledTransferKeys: transferKey } },
        { session, new: true },
      );
      if (!updated)
        throw new AppError(404, "MONTH_NOT_FOUND", "মাসটি পাওয়া যায়নি");
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "SETTLEMENT_CHECK_UPDATED",
          entityType: "Month",
          entityId: month._id,
          after: { transferKey, settled },
        },
        session,
      );
      return updated.settledTransferKeys ?? [];
    });

    return NextResponse.json({ ok: true, settledTransferKeys });
  } catch (err) {
    return handleApiError(err);
  }
}
