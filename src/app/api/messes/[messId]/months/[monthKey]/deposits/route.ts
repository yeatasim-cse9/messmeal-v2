import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeDeposit } from "@/lib/mess-serialize";
import { takaToPaisa } from "@/lib/money";
import { assertMonthOpen, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import { createDepositSchema, selfDepositSchema } from "@/lib/validators/bill-deposit";
import { Deposit } from "@/models/Deposit";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

function assertMonthKey(monthKey: string) {
  if (!MONTH_KEY_REGEX.test(monthKey))
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { membership } = await requireMessAccess(messId, undefined, req);
    assertMonthKey(monthKey);
    const month = await Month.findOne({ messId, monthKey }).lean();
    const snapshotIds = month ? month.memberIds.map(String) : [];
    const [memberships, deposits] = await Promise.all([
      MessMembership.find({
        messId,
        $or: [{ status: "active" }, ...(snapshotIds.length ? [{ _id: { $in: snapshotIds } }] : [])],
      }).sort({ status: 1, joinedAt: 1 }).lean(),
      month
        ? Deposit.find({ messId, monthId: month._id, isDeleted: false }).sort({ date: 1, createdAt: 1 })
        : Promise.resolve([]),
    ]);
    let verifiedTotalPaisa = 0;
    let pendingTotalPaisa = 0;
    let running = 0;
    const serialized = deposits.map((d) => {
      if (d.status === "verified") { verifiedTotalPaisa += d.amountPaisa; running += d.amountPaisa; }
      if (d.status === "pending") pendingTotalPaisa += d.amountPaisa;
      return { ...serializeDeposit(d), runningTotalPaisa: running };
    });
    return NextResponse.json({
      monthStatus: month?.status ?? "open",
      myRole: membership.role,
      myMembershipId: String(membership._id),
      members: memberships.map((m) => ({ id: String(m._id), displayName: m.displayName, role: m.role, status: m.status })),
      deposits: serialized,
      verifiedTotalPaisa,
      pendingTotalPaisa,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user, membership } = await requireMessAccess(messId, undefined, req);
    assertMonthKey(monthKey);
    const privileged = membership.role === "manager" || membership.role === "co_manager";
    const raw = await req.json();
    let parsed: { date: string; amountTaka: number; method: "bKash" | "Nagad" | "Rocket" | "cash" | "bank"; trxId: string };
    let memberId: string;
    if (privileged) {
      const p = createDepositSchema.parse(raw);
      parsed = p;
      memberId = p.memberId;
    } else {
      parsed = selfDepositSchema.parse(raw);
      memberId = String(membership._id);
    }
    if (!parsed.date.startsWith(`${monthKey}-`))
      throw new AppError(400, "DATE_MONTH_MISMATCH", "তারিখটি নির্বাচিত মাসের মধ্যে নয়");
    const amountPaisa = takaToPaisa(parsed.amountTaka);
    if (amountPaisa <= 0) throw new AppError(400, "INVALID_AMOUNT", "টাকার পরিমাণ সঠিক নয়");

    const deposit = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      assertMonthOpen(month);
      if (!mongoose.Types.ObjectId.isValid(memberId))
        throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
      const member = await MessMembership.findOne({ _id: memberId, messId }).select("_id").session(session);
      if (!member) throw new AppError(400, "MEMBER_NOT_IN_MESS", "এই সদস্য এই মেসের নন");
      const [created] = await Deposit.create(
        [{
          messId, monthId: month._id, memberId, date: parsed.date, amountPaisa,
          method: parsed.method, trxId: parsed.trxId ?? "",
          status: privileged ? "verified" : "pending",
          verifiedBy: privileged ? user._id : null,
          isDeleted: false, createdBy: user._id,
        }],
        { session },
      );
      if (!created) throw new AppError(500, "CREATE_FAILED", "জমা যোগ করা যায়নি");
      await writeAuditLog(
        {
          messId, monthId: month._id, actorUserId: user._id,
          action: privileged ? "DEPOSIT_CREATED" : "DEPOSIT_SUBMITTED_PENDING",
          entityType: "Deposit", entityId: created._id, after: serializeDeposit(created),
        },
        session,
      );
      return created;
    });
    return NextResponse.json({ deposit: serializeDeposit(deposit) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
