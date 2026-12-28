import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeExpense } from "@/lib/mess-serialize";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { reviewExpenseSchema } from "@/lib/validators/expense";
import { matchesAutoCompleteDuty } from "@/lib/expense-approval";
import { BazaarDuty } from "@/models/BazaarDuty";
import { Expense } from "@/models/Expense";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = {
  params: Promise<{ messId: string; monthKey: string; expenseId: string }>;
};

/**
 * Manager 1-click review of a shopper-submitted expense (Task 37).
 * Approve → verified (enters ledger) + auto-complete matching scheduled
 * bazaar duty, same transaction. Reject → rejected (never in ledger).
 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, expenseId } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
      throw new AppError(400, "INVALID_EXPENSE_ID", "খরচের আইডি সঠিক নয়");
    }
    const body = reviewExpenseSchema.parse(await req.json());

    const result = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const expense = await Expense.findOne({
        _id: expenseId,
        messId,
        monthId: month._id,
        isDeleted: false,
      }).session(session);
      if (!expense) {
        throw new AppError(404, "EXPENSE_NOT_FOUND", "খরচটি পাওয়া যায়নি");
      }
      if (expense.approvalStatus !== "pending") {
        throw new AppError(
          409,
          "NOT_PENDING",
          "এই খরচটি যাচাইয়ের অপেক্ষায় নেই",
        );
      }
      const before = serializeExpense(expense, { forAudit: true });
      expense.reviewedBy = user._id;
      expense.reviewedAt = new Date();
      let dutyCompleted = false;
      if (body.action === "approve") {
        expense.approvalStatus = "verified";
        expense.rejectionReason = null;
        await expense.save({ session });
        if (expense.submittedByMemberId) {
          const duty = await BazaarDuty.findOne({
            messId,
            monthId: month._id,
            date: expense.date,
            assignedMemberId: expense.submittedByMemberId,
            status: "scheduled",
          }).session(session);
          if (
            duty &&
            matchesAutoCompleteDuty(
              {
                date: duty.date,
                assignedMemberId: String(duty.assignedMemberId),
                status: duty.status,
              },
              {
                date: expense.date,
                submittedByMemberId: String(expense.submittedByMemberId),
              },
            )
          ) {
            duty.status = "completed";
            await duty.save({ session });
            dutyCompleted = true;
          }
        }
      } else {
        expense.approvalStatus = "rejected";
        expense.rejectionReason = body.reason?.trim() || null;
        await expense.save({ session });
      }
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: body.action === "approve" ? "EXPENSE_APPROVED" : "EXPENSE_REJECTED",
          entityType: "Expense",
          entityId: expense._id,
          before,
          after: serializeExpense(expense, { forAudit: true }),
        },
        session,
      );
      return { expense, dutyCompleted };
    });

    return NextResponse.json({
      expense: serializeExpense(result.expense),
      dutyCompleted: result.dutyCompleted,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
