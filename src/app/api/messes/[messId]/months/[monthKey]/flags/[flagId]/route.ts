import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeEntryFlag } from "@/lib/mess-serialize";
import { requireMessAccess } from "@/lib/rbac";
import { resolveEntryFlagSchema } from "@/lib/validators/transparency";
import { EntryFlag } from "@/models/EntryFlag";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = {
  params: Promise<{ messId: string; monthKey: string; flagId: string }>;
};

/** Resolve an entry flag (manager/co_manager only). Idempotent. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, flagId } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    if (!MONTH_KEY_REGEX.test(monthKey))
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    if (!mongoose.Types.ObjectId.isValid(flagId))
      throw new AppError(400, "INVALID_FLAG_ID", "প্রশ্নের আইডি সঠিক নয়");
    const raw = await req.json().catch(() => ({}));
    const body = resolveEntryFlagSchema.parse(raw ?? {});

    const flag = await withMongoTransaction(async (session) => {
      const month = await Month.findOne({ messId, monthKey }).session(session);
      if (!month)
        throw new AppError(404, "MONTH_NOT_FOUND", "মাসটি পাওয়া যায়নি");
      const existing = await EntryFlag.findOne({
        _id: flagId,
        messId,
        monthId: month._id,
      }).session(session);
      if (!existing)
        throw new AppError(404, "FLAG_NOT_FOUND", "প্রশ্নটি পাওয়া যায়নি");
      if (existing.status === "resolved") return existing;

      const before = serializeEntryFlag(existing);
      existing.status = "resolved";
      existing.resolutionNote = body.resolutionNote?.trim() || null;
      existing.resolvedByUserId = user._id as never;
      existing.resolvedAt = new Date();
      await existing.save({ session });
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "ENTRY_FLAG_RESOLVED",
          entityType: "EntryFlag",
          entityId: existing._id,
          before,
          after: serializeEntryFlag(existing),
        },
        session,
      );
      return existing;
    });

    const raiser = await MessMembership.findOne({
      _id: flag.raisedByMemberId,
      messId,
    })
      .select("displayName")
      .lean();
    return NextResponse.json({
      flag: serializeEntryFlag(flag, raiser?.displayName ?? null),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
