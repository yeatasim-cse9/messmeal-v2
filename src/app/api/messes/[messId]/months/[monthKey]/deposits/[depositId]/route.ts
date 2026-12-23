import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeDeposit } from "@/lib/mess-serialize";
import { takaToPaisa } from "@/lib/money";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { updateDepositSchema } from "@/lib/validators/bill-deposit";
import { Deposit } from "@/models/Deposit";
import { MessMembership } from "@/models/MessMembership";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string; depositId: string }> };

function assertIds(monthKey: string, depositId: string) {
  if (!MONTH_KEY_REGEX.test(monthKey))
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
  if (!mongoose.Types.ObjectId.isValid(depositId))
    throw new AppError(400, "INVALID_DEPOSIT_ID", "জমার আইডি সঠিক নয়");
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, depositId } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager", "co_manager"], req);
    assertIds(monthKey, depositId);
    const body = updateDepositSchema.parse(await req.json());
    if ("date" in body && !body.date.startsWith(`${monthKey}-`))
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");

    const deposit = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const existing = await Deposit.findOne({ _id: depositId, messId, monthId: month._id, isDeleted: false }).session(session);
      if (!existing) throw new AppError(404, "DEPOSIT_NOT_FOUND", "জমাটি পাওয়া যায়নি");
      const before = serializeDeposit(existing);
      let action: string;
      if ("action" in body) {
        existing.status = body.action === "verify" ? "verified" : "rejected";
        existing.verifiedBy = user._id as never;
        action = body.action === "verify" ? "DEPOSIT_VERIFIED" : "DEPOSIT_REJECTED";
      } else {
        const amountPaisa = takaToPaisa(body.amountTaka);
        if (amountPaisa <= 0) throw new AppError(400, "INVALID_AMOUNT", "টাকার পরিমাণ সঠিক নয়");
        if (!mongoose.Types.ObjectId.isValid(body.memberId))
          throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
        const member = await MessMembership.findOne({ _id: body.memberId, messId }).select("_id").session(session);
        if (!member) throw new AppError(400, "MEMBER_NOT_IN_MESS", "এই সদস্য এই মেসের নন");
        existing.date = body.date;
        existing.memberId = body.memberId as never;
        existing.amountPaisa = amountPaisa;
        existing.method = body.method;
        existing.trxId = body.trxId ?? "";
        action = "DEPOSIT_UPDATED";
      }
      await existing.save({ session });
      await writeAuditLog(
        { messId, monthId: month._id, actorUserId: user._id, action, entityType: "Deposit", entityId: existing._id, before, after: serializeDeposit(existing) },
        session,
      );
      return existing;
    });
    return NextResponse.json({ deposit: serializeDeposit(deposit) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, depositId } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager", "co_manager"], req);
    assertIds(monthKey, depositId);
    await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const existing = await Deposit.findOne({ _id: depositId, messId, monthId: month._id, isDeleted: false }).session(session);
      if (!existing) throw new AppError(404, "DEPOSIT_NOT_FOUND", "জমাটি পাওয়া যায়নি");
      const before = serializeDeposit(existing);
      existing.isDeleted = true;
      await existing.save({ session });
      await writeAuditLog(
        { messId, monthId: month._id, actorUserId: user._id, action: "DEPOSIT_DELETED", entityType: "Deposit", entityId: existing._id, before },
        session,
      );
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
