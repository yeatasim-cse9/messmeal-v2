import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeExpense } from "@/lib/mess-serialize";
import { takaToPaisa } from "@/lib/money";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import {
  assertBakiEditAllowed,
  updateExpenseSchema,
} from "@/lib/validators/expense";
import { Expense } from "@/models/Expense";
import { canModifyExpense, resolveExpenseSubmission } from "@/lib/expense-approval";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = {
  params: Promise<{ messId: string; monthKey: string; expenseId: string }>;
};

function assertIds(monthKey: string, expenseId: string) {
  if (!MONTH_KEY_REGEX.test(monthKey)) {
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
  }
  if (!mongoose.Types.ObjectId.isValid(expenseId)) {
    throw new AppError(400, "INVALID_EXPENSE_ID", "খরচের আইডি সঠিক নয়");
  }
}

/** On-demand receipt fetch: GET .../expenses/[id]?receipt=1 (list omits blob). */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, expenseId } = await ctx.params;
    await requireMessAccess(messId, undefined, req);
    assertIds(monthKey, expenseId);
    const month = await Month.findOne({ messId, monthKey }).select("_id").lean();
    if (!month) throw new AppError(404, "EXPENSE_NOT_FOUND", "খরচটি পাওয়া যায়নি");
    const expense = await Expense.findOne({
      _id: expenseId, messId, monthId: month._id, isDeleted: false,
    }).select("receiptImage").lean();
    if (!expense) throw new AppError(404, "EXPENSE_NOT_FOUND", "খরচটি পাওয়া যায়নি");
    return NextResponse.json(
      { receiptImage: expense.receiptImage ?? null },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, expenseId } = await ctx.params;
    const { user, membership } = await requireMessAccess(
      messId,
      ["manager", "co_manager", "member"],
      req,
    );
    assertIds(monthKey, expenseId);
    const body = updateExpenseSchema.parse(await req.json());
    if (!body.date.startsWith(`${monthKey}-`)) {
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    }
    const amountPaisa = takaToPaisa(body.amountTaka);
    if (amountPaisa <= 0) {
      throw new AppError(400, "INVALID_AMOUNT", "টাকার পরিমাণ সঠিক নয়");
    }

    const expense = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const existing = await Expense.findOne({
        _id: expenseId,
        messId,
        monthId: month._id,
        isDeleted: false,
      }).session(session);
      if (!existing) {
        throw new AppError(404, "EXPENSE_NOT_FOUND", "খরচটি পাওয়া যায়নি");
      }
      if (
        !canModifyExpense({
          role: membership.role,
          membershipId: String(membership._id),
          approvalStatus: existing.approvalStatus,
          submittedByMemberId: existing.submittedByMemberId
            ? String(existing.submittedByMemberId)
            : null,
        })
      ) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "শুধুমাত্র নিজের যাচাই-বাকি খরচ বদলানো যাবে",
        );
      }
      assertBakiEditAllowed(existing, { source: body.source, amountPaisa });
      const before = serializeExpense(existing, { forAudit: true });

      const paidByMemberId: string | null = resolveExpenseSubmission({
        role: membership.role,
        membershipId: String(membership._id),
        source: body.source,
        paidByMemberId: body.paidByMemberId ?? null,
      }).paidByMemberId;
      if (body.source === "personal") {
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

      existing.date = body.date;
      existing.desc = body.desc;
      existing.category = body.category;
      existing.source = body.source;
      existing.paidByMemberId = paidByMemberId as never;
      existing.amountPaisa = amountPaisa;
      if (body.items !== undefined) existing.items = body.items;
      // undefined = keep existing receipt; null = remove it.
      if (body.receiptImage !== undefined)
        existing.receiptImage = body.receiptImage;
      await existing.save({ session });

      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "EXPENSE_UPDATED",
          entityType: "Expense",
          entityId: existing._id,
          before,
          after: serializeExpense(existing, { forAudit: true }),
        },
        session,
      );
      return existing;
    });

    return NextResponse.json({ expense: serializeExpense(expense) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, expenseId } = await ctx.params;
    const { user, membership } = await requireMessAccess(
      messId,
      ["manager", "co_manager", "member"],
      req,
    );
    assertIds(monthKey, expenseId);

    await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const existing = await Expense.findOne({
        _id: expenseId,
        messId,
        monthId: month._id,
        isDeleted: false,
      }).session(session);
      if (!existing) {
        throw new AppError(404, "EXPENSE_NOT_FOUND", "খরচটি পাওয়া যায়নি");
      }
      if (
        !canModifyExpense({
          role: membership.role,
          membershipId: String(membership._id),
          approvalStatus: existing.approvalStatus,
          submittedByMemberId: existing.submittedByMemberId
            ? String(existing.submittedByMemberId)
            : null,
        })
      ) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "শুধুমাত্র নিজের যাচাই-বাকি খরচ মুছা যাবে",
        );
      }
      if (existing.bakiPaidPaisa > 0) {
        throw new AppError(
          409,
          "BAKI_HAS_PAYMENTS",
          "আগে এই বাকির পরিশোধ এন্ট্রিগুলো মুছুন",
        );
      }
      const before = serializeExpense(existing, { forAudit: true });
      existing.isDeleted = true;
      await existing.save({ session });
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "EXPENSE_DELETED",
          entityType: "Expense",
          entityId: existing._id,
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
