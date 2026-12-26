import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { lastDayOfMonth } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeBazaarDuty } from "@/lib/mess-serialize";
import { requireMessAccess } from "@/lib/rbac";
import { updateBazaarDutySchema } from "@/lib/validators/transparency";
import { BazaarDuty } from "@/models/BazaarDuty";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = {
  params: Promise<{ messId: string; monthKey: string; dutyId: string }>;
};

function assertIds(monthKey: string, dutyId: string) {
  if (!MONTH_KEY_REGEX.test(monthKey))
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
  if (!mongoose.Types.ObjectId.isValid(dutyId))
    throw new AppError(400, "INVALID_DUTY_ID", "ডিউটির আইডি সঠিক নয়");
}

async function findDutyOr404(
  messId: string,
  monthKey: string,
  dutyId: string,
  session: mongoose.ClientSession,
) {
  const month = await Month.findOne({ messId, monthKey }).session(session);
  if (!month) throw new AppError(404, "MONTH_NOT_FOUND", "মাসটি পাওয়া যায়নি");
  const duty = await BazaarDuty.findOne({
    _id: dutyId,
    messId,
    monthId: month._id,
  }).session(session);
  if (!duty) throw new AppError(404, "DUTY_NOT_FOUND", "ডিউটিটি পাওয়া যায়নি");
  return { month, duty };
}

/** Update a bazaar duty (manager/co_manager only). */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, dutyId } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    assertIds(monthKey, dutyId);
    const body = updateBazaarDutySchema.parse(await req.json());
    if (
      body.date &&
      (!body.date.startsWith(`${monthKey}-`) ||
        body.date > lastDayOfMonth(monthKey))
    )
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    if (
      body.assignedMemberId &&
      !mongoose.Types.ObjectId.isValid(body.assignedMemberId)
    )
      throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");

    const duty = await withMongoTransaction(async (session) => {
      const { month, duty: existing } = await findDutyOr404(
        messId,
        monthKey,
        dutyId,
        session,
      );
      if (body.assignedMemberId) {
        const member = await MessMembership.findOne({
          _id: body.assignedMemberId,
          messId,
        })
          .select("_id")
          .session(session);
        if (!member)
          throw new AppError(400, "MEMBER_NOT_IN_MESS", "এই সদস্য এই মেসের নন");
      }
      const before = serializeBazaarDuty(existing);
      if (body.status !== undefined) existing.status = body.status;
      if (body.assignedMemberId !== undefined)
        existing.assignedMemberId = body.assignedMemberId as never;
      if (body.date !== undefined) existing.date = body.date;
      if (body.note !== undefined) existing.note = body.note;
      await existing.save({ session });
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "BAZAAR_DUTY_UPDATED",
          entityType: "BazaarDuty",
          entityId: existing._id,
          before,
          after: serializeBazaarDuty(existing),
        },
        session,
      );
      return existing;
    });

    const assignee = await MessMembership.findOne({
      _id: duty.assignedMemberId,
      messId,
    })
      .select("displayName")
      .lean();
    return NextResponse.json({
      duty: serializeBazaarDuty(duty, assignee?.displayName ?? null),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Delete a bazaar duty (manager/co_manager only). */
export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, dutyId } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    assertIds(monthKey, dutyId);

    await withMongoTransaction(async (session) => {
      const { month, duty } = await findDutyOr404(
        messId,
        monthKey,
        dutyId,
        session,
      );
      const before = serializeBazaarDuty(duty);
      await BazaarDuty.deleteOne({ _id: duty._id, messId }).session(session);
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "BAZAAR_DUTY_DELETED",
          entityType: "BazaarDuty",
          entityId: duty._id,
          before,
        },
        session,
      );
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
