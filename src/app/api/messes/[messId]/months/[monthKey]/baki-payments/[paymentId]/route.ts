import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeBakiPayment } from "@/lib/mess-serialize";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { BakiPayment } from "@/models/BakiPayment";
import { Expense } from "@/models/Expense";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = {
  params: Promise<{ messId: string; monthKey: string; paymentId: string }>;
};

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, paymentId } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
      throw new AppError(400, "INVALID_PAYMENT_ID", "পরিশোধের আইডি সঠিক নয়");
    }

    await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const payment = await BakiPayment.findOne({
        _id: paymentId,
        messId,
        monthId: month._id,
        isDeleted: false,
      }).session(session);
      if (!payment) {
        throw new AppError(404, "PAYMENT_NOT_FOUND", "পরিশোধ এন্ট্রিটি পাওয়া যায়নি");
      }
      const before = serializeBakiPayment(payment);
      payment.isDeleted = true;
      await payment.save({ session });

      const expense = await Expense.findOne({
        _id: payment.expenseId,
        messId,
        monthId: month._id,
      }).session(session);
      if (expense) {
        expense.bakiPaidPaisa = Math.max(
          0,
          expense.bakiPaidPaisa - payment.amountPaisa,
        );
        await expense.save({ session });
      }

      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "BAKI_PAYMENT_DELETED",
          entityType: "BakiPayment",
          entityId: payment._id,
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
