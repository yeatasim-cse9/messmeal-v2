import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeBakiPayment, serializeExpense } from "@/lib/mess-serialize";
import { takaToPaisa } from "@/lib/money";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { createExpenseSchema } from "@/lib/validators/expense";
import { isLedgerExpense, resolveExpenseSubmission } from "@/lib/expense-approval";
import { BakiPayment } from "@/models/BakiPayment";
import { Expense } from "@/models/Expense";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

function assertMonthKey(monthKey: string) {
  if (!MONTH_KEY_REGEX.test(monthKey)) {
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
  }
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { membership } = await requireMessAccess(messId, undefined, req);
    assertMonthKey(monthKey);

    const month = await Month.findOne({ messId, monthKey }).lean();
    const snapshotIds = month ? month.memberIds.map(String) : [];
    const [memberships, expenses, payments] = await Promise.all([
      MessMembership.find({
        messId,
        $or: [
          { status: "active" },
          ...(snapshotIds.length ? [{ _id: { $in: snapshotIds } }] : []),
        ],
      })
        .sort({ status: 1, joinedAt: 1 })
        .lean(),
      month
        ? Expense.aggregate([
            { $match: { messId: month.messId, monthId: month._id, isDeleted: false } },
            { $sort: { date: 1, createdAt: 1 } },
            // hasReceipt without shipping the base64 blob in list payloads.
            { $addFields: { hasReceipt: { $gt: [{ $strLenCP: { $ifNull: ["$receiptImage", ""] } }, 0] } } },
            { $project: { receiptImage: 0 } },
          ])
        : Promise.resolve([]),
      month
        ? BakiPayment.find({ messId, monthId: month._id, isDeleted: false })
            .sort({ date: 1, createdAt: 1 })
        : Promise.resolve([]),
    ]);

    const totals = {
      foodCostPaisa: 0,
      otherCostPaisa: 0,
      totalBakiCreatedPaisa: 0,
      totalBakiPaidPaisa: 0,
      bakiDuePaisa: 0,
    };
    let running = 0;
    const serialized = expenses.map((e) => {
      // Pending/rejected submissions never distort totals or running sum.
      if (isLedgerExpense(e.approvalStatus)) {
        if (e.category === "bazaar") totals.foodCostPaisa += e.amountPaisa;
        else totals.otherCostPaisa += e.amountPaisa;
        if (e.source === "baki") {
          totals.totalBakiCreatedPaisa += e.amountPaisa;
          totals.totalBakiPaidPaisa += e.bakiPaidPaisa;
        }
        running += e.amountPaisa;
      }
      return { ...serializeExpense(e, { includeReceipt: false }), runningTotalPaisa: running };
    });
    totals.bakiDuePaisa = totals.totalBakiCreatedPaisa - totals.totalBakiPaidPaisa;

    return NextResponse.json({
      monthStatus: month?.status ?? "open",
      myRole: membership.role,
      myMembershipId: String(membership._id),
      members: memberships.map((m) => ({
        id: String(m._id),
        displayName: m.displayName,
        role: m.role,
        status: m.status,
      })),
      expenses: serialized,
      bakiPayments: payments.map(serializeBakiPayment),
      totals,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user, membership } = await requireMessAccess(
      messId,
      ["manager", "co_manager", "member"],
      req,
    );
    assertMonthKey(monthKey);
    const body = createExpenseSchema.parse(await req.json());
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

      const submission = resolveExpenseSubmission({
        role: membership.role,
        membershipId: String(membership._id),
        source: body.source,
        paidByMemberId: body.paidByMemberId ?? null,
      });
      const paidByMemberId: string | null = submission.paidByMemberId;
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

      const [created] = await Expense.create(
        [
          {
            messId,
            monthId: month._id,
            date: body.date,
            desc: body.desc,
            category: body.category,
            source: body.source,
            paidByMemberId,
            amountPaisa,
            bakiPaidPaisa: 0,
            approvalStatus: submission.approvalStatus,
            items: body.items?.length ? body.items : undefined,
            submittedByMemberId: submission.submittedByMemberId,
            receiptImage: body.receiptImage ?? null,
            isDeleted: false,
            createdBy: user._id,
          },
        ],
        { session },
      );
      if (!created) throw new AppError(500, "CREATE_FAILED", "খরচ যোগ করা যায়নি");
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: submission.auditAction,
          entityType: "Expense",
          entityId: created._id,
          after: serializeExpense(created, { forAudit: true }),
        },
        session,
      );
      return created;
    });

    return NextResponse.json({ expense: serializeExpense(expense) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
