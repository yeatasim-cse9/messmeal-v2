import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeBill } from "@/lib/mess-serialize";
import { takaToPaisa } from "@/lib/money";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { toggleBillPaidSchema, updateBillSchema } from "@/lib/validators/bill-deposit";
import { Bill } from "@/models/Bill";
import { Month } from "@/models/Month";
import { MessMembership } from "@/models/MessMembership";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string; billId: string }> };

function assertIds(monthKey: string, billId: string) {
  if (!MONTH_KEY_REGEX.test(monthKey))
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
  if (!mongoose.Types.ObjectId.isValid(billId))
    throw new AppError(400, "INVALID_BILL_ID", "বিলের আইডি সঠিক নয়");
}

/** On-demand receipt fetch: GET .../bills/[id]?receipt=1 (list omits blob). */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, billId } = await ctx.params;
    await requireMessAccess(messId, undefined, req);
    assertIds(monthKey, billId);
    const month = await Month.findOne({ messId, monthKey }).select("_id").lean();
    if (!month) throw new AppError(404, "BILL_NOT_FOUND", "বিলটি পাওয়া যায়নি");
    const bill = await Bill.findOne({
      _id: billId, messId, monthId: month._id, isDeleted: false,
    }).select("receiptImage").lean();
    if (!bill) throw new AppError(404, "BILL_NOT_FOUND", "বিলটি পাওয়া যায়নি");
    return NextResponse.json(
      { receiptImage: bill.receiptImage ?? null },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, billId } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager", "co_manager"], req);
    assertIds(monthKey, billId);
    const raw = await req.json();
    // Payout toggle: { isPaid: boolean } only (no full bill payload).
    if (raw && typeof raw === "object" && "isPaid" in raw && !("date" in raw)) {
      const { isPaid } = toggleBillPaidSchema.parse(raw);
      const toggled = await withMongoTransaction(async (session) => {
        const month = await getOrCreateMonth(messId, monthKey, session);
        assertMonthOpen(month);
        const existing = await Bill.findOne({ _id: billId, messId, monthId: month._id, isDeleted: false }).session(session);
        if (!existing) throw new AppError(404, "BILL_NOT_FOUND", "বিলটি পাওয়া যায়নি");
        const before = serializeBill(existing, { forAudit: true });
        existing.isPaid = isPaid;
        existing.paidAt = isPaid ? new Date() : null;
        await existing.save({ session });
        await writeAuditLog(
          { messId, monthId: month._id, actorUserId: user._id, action: "BILL_PAID_UPDATED", entityType: "Bill", entityId: existing._id, before, after: serializeBill(existing, { forAudit: true }) },
          session,
        );
        return existing;
      });
      return NextResponse.json({ bill: serializeBill(toggled) });
    }
    const body = updateBillSchema.parse(raw);
    if (!body.date.startsWith(`${monthKey}-`))
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    const amountPaisa = takaToPaisa(body.amountTaka);
    if (amountPaisa <= 0) throw new AppError(400, "INVALID_AMOUNT", "টাকার পরিমাণ সঠিক নয়");

    const bill = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const existing = await Bill.findOne({ _id: billId, messId, monthId: month._id, isDeleted: false }).session(session);
      if (!existing) throw new AppError(404, "BILL_NOT_FOUND", "বিলটি পাওয়া যায়নি");
      const ids = [...new Set([...(body.paidByMemberId ? [body.paidByMemberId] : []), ...body.splitAmongMemberIds])];
      for (const id of ids)
        if (!mongoose.Types.ObjectId.isValid(id))
          throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
      if (ids.length) {
        const found = await MessMembership.countDocuments({ _id: { $in: ids }, messId }).session(session);
        if (found !== ids.length)
          throw new AppError(400, "MEMBER_NOT_IN_MESS", "কোনো সদস্য এই মেসের নন");
      }
      const before = serializeBill(existing, { forAudit: true });
      existing.date = body.date;
      existing.name = body.name;
      existing.amountPaisa = amountPaisa;
      existing.paidByMemberId = (body.paidByMemberId || null) as never;
      existing.splitAmongMemberIds = body.splitAmongMemberIds as never;
      // undefined = keep existing receipt; null = remove it.
      if (body.receiptImage !== undefined)
        existing.receiptImage = body.receiptImage;
      await existing.save({ session });
      await writeAuditLog(
        { messId, monthId: month._id, actorUserId: user._id, action: "BILL_UPDATED", entityType: "Bill", entityId: existing._id, before, after: serializeBill(existing, { forAudit: true }) },
        session,
      );
      return existing;
    });
    return NextResponse.json({ bill: serializeBill(bill) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey, billId } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager", "co_manager"], req);
    assertIds(monthKey, billId);
    await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      const existing = await Bill.findOne({ _id: billId, messId, monthId: month._id, isDeleted: false }).session(session);
      if (!existing) throw new AppError(404, "BILL_NOT_FOUND", "বিলটি পাওয়া যায়নি");
      const before = serializeBill(existing, { forAudit: true });
      existing.isDeleted = true;
      await existing.save({ session });
      await writeAuditLog(
        { messId, monthId: month._id, actorUserId: user._id, action: "BILL_DELETED", entityType: "Bill", entityId: existing._id, before },
        session,
      );
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
