import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeBakiPayment, serializeExpense } from "@/lib/mess-serialize";
import { takaToPaisa } from "@/lib/money";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import {
  assertBakiPaymentWithinRemaining,
  createBakiPaymentSchema,
} from "@/lib/validators/expense";
import { BakiPayment } from "@/models/BakiPayment";
import { Expense } from "@/models/Expense";
import { MessMembership } from "@/models/MessMembership";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const body = createBakiPaymentSchema.parse(await req.json());
    if (!body.date.startsWith(`${monthKey}-`)) {
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    }
    if (!mongoose.Types.ObjectId.isValid(body.expenseId)) {
      throw new AppError(400, "INVALID_EXPENSE_ID", "খরচের আইডি সঠিক নয়");
    }
    const amountPaisa = takaToPaisa(body.amountTaka);
    if (amountPaisa <= 0) {
      throw new AppError(400, "INVALID_AMOUNT", "টাকার পরিমাণ সঠিক নয়");
    }

    const result = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);

      const expense = await Expense.findOne({
        _id: body.expenseId,
        messId,
        monthId: month._id,
        source: "baki",
        isDeleted: false,
        approvalStatus: { $nin: ["pending", "rejected"] },
      }).session(session);
      if (!expense) {
        throw new AppError(404, "BAKI_NOT_FOUND", "বাকির খরচটি পাওয়া যায়নি");
      }
      assertBakiPaymentWithinRemaining(
        expense.amountPaisa,
        expense.bakiPaidPaisa,
        amountPaisa,
      );

      let paidByMemberId: string | null = null;
      if (body.paidFrom === "personal") {
        paidByMemberId = body.paidByMemberId ?? null;
        if (!paidByMemberId || !mongoose.Types.ObjectId.isValid(paidByMemberId)) {
          throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
        }
        const payer = await MessMembership.findOne({
          _id: paidByMemberId,
          messId,
        })
          .select("_id")
          .session(session);
        if (!payer) {
          throw new AppError(400, "MEMBER_NOT_IN_MESS", "এই সদস্য এই মেসের নন");
        }
      }

      const [payment] = await BakiPayment.create(
        [
          {
            messId,
            monthId: month._id,
            expenseId: expense._id,
            date: body.date,
            paidFrom: body.paidFrom,
            paidByMemberId,
            amountPaisa,
            note: body.note ?? "",
            isDeleted: false,
            createdBy: user._id,
          },
        ],
        { session },
      );
      if (!payment) throw new AppError(500, "CREATE_FAILED", "পরিশোধ যোগ করা যায়নি");

      expense.bakiPaidPaisa += amountPaisa;
      await expense.save({ session });

      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "BAKI_PAYMENT_RECORDED",
          entityType: "BakiPayment",
          entityId: payment._id,
          after: {
            ...serializeBakiPayment(payment),
            expenseBakiPaidPaisa: expense.bakiPaidPaisa,
          },
        },
        session,
      );
      return { payment, expense };
    });

    return NextResponse.json(
      {
        payment: serializeBakiPayment(result.payment),
        expense: serializeExpense(result.expense),
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
