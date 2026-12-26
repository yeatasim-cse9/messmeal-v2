import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeEntryFlag } from "@/lib/mess-serialize";
import { requireMessAccess } from "@/lib/rbac";
import { createEntryFlagSchema } from "@/lib/validators/transparency";
import { Bill } from "@/models/Bill";
import { EntryFlag } from "@/models/EntryFlag";
import { Expense } from "@/models/Expense";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

function assertMonthKey(monthKey: string) {
  if (!MONTH_KEY_REGEX.test(monthKey))
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
}

async function memberNameMap(messId: string, memberIds: unknown[]) {
  const ids = [...new Set(memberIds.map(String))];
  if (!ids.length) return new Map<string, string>();
  const members = await MessMembership.find({ _id: { $in: ids }, messId })
    .select("displayName")
    .lean();
  return new Map(members.map((m) => [String(m._id), m.displayName]));
}

/**
 * Entry flags (member questions on an expense/bill). Any active member
 * may view and raise; flags work on locked months too — questioning a
 * locked entry is exactly the transparency use case. Accounting math
 * is never affected.
 */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { membership } = await requireMessAccess(messId, undefined, req);
    assertMonthKey(monthKey);

    const month = await Month.findOne({ messId, monthKey }).lean();
    if (!month) {
      return NextResponse.json({
        flags: [],
        myRole: membership.role,
        myMembershipId: String(membership._id),
        monthStatus: "open",
      });
    }

    const flags = await EntryFlag.find({ messId, monthId: month._id }).sort({
      createdAt: -1,
    });
    const names = await memberNameMap(
      messId,
      flags.map((f) => f.raisedByMemberId),
    );

    return NextResponse.json({
      flags: flags.map((f) =>
        serializeEntryFlag(f, names.get(String(f.raisedByMemberId)) ?? null),
      ),
      myRole: membership.role,
      myMembershipId: String(membership._id),
      monthStatus: month.status,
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
    const body = createEntryFlagSchema.parse(await req.json());
    if (!mongoose.Types.ObjectId.isValid(body.entityId))
      throw new AppError(400, "INVALID_ENTITY_ID", "এন্ট্রির আইডি সঠিক নয়");

    const flag = await withMongoTransaction(async (session) => {
      const month = await Month.findOne({ messId, monthKey }).session(session);
      if (!month)
        throw new AppError(404, "MONTH_NOT_FOUND", "মাসটি পাওয়া যায়নি");

      // Tenant isolation: the entity must belong to this mess + month
      // and not be deleted; anything else is a plain 404.
      const entityFilter = {
        _id: body.entityId,
        messId,
        monthId: month._id,
        isDeleted: false,
      };
      const entity =
        body.entityType === "expense"
          ? await Expense.findOne(entityFilter).select("_id").session(session)
          : await Bill.findOne(entityFilter).select("_id").session(session);
      if (!entity)
        throw new AppError(404, "ENTITY_NOT_FOUND", "এন্ট্রিটি পাওয়া যায়নি");

      const [created] = await EntryFlag.create(
        [
          {
            messId,
            monthId: month._id,
            entityType: body.entityType,
            entityId: body.entityId,
            raisedByMemberId: membership._id,
            note: body.note,
            status: "open",
            resolutionNote: null,
            resolvedByUserId: null,
            resolvedAt: null,
          },
        ],
        { session },
      );
      if (!created)
        throw new AppError(500, "CREATE_FAILED", "প্রশ্নটি যোগ করা যায়নি");
      await writeAuditLog(
        {
          messId,
          monthId: month._id,
          actorUserId: user._id,
          action: "ENTRY_FLAG_CREATED",
          entityType: "EntryFlag",
          entityId: created._id,
          after: serializeEntryFlag(created, membership.displayName),
        },
        session,
      );
      return created;
    });

    return NextResponse.json(
      { flag: serializeEntryFlag(flag, membership.displayName) },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
