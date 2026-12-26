import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { lastDayOfMonth } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeBazaarDuty } from "@/lib/mess-serialize";
import { getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import {
  createBazaarDutySchema,
  normalizeBazaarDutyCreate,
} from "@/lib/validators/transparency";
import { BazaarDuty } from "@/models/BazaarDuty";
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
 * Bazaar duty roster. Any active member may view; manager/co_manager
 * create (single or bulk). Purely organizational — accounting math is
 * never affected, and marking duties works on locked months too.
 */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { membership } = await requireMessAccess(messId, undefined, req);
    assertMonthKey(monthKey);

    const month = await Month.findOne({ messId, monthKey }).lean();
    const [memberships, duties] = await Promise.all([
      MessMembership.find({ messId, status: "active" })
        .sort({ joinedAt: 1 })
        .lean(),
      month
        ? BazaarDuty.find({ messId, monthId: month._id }).sort({
            date: 1,
            createdAt: 1,
          })
        : Promise.resolve([]),
    ]);
    const names = await memberNameMap(
      messId,
      duties.map((d) => d.assignedMemberId),
    );

    return NextResponse.json({
      duties: duties.map((d) =>
        serializeBazaarDuty(d, names.get(String(d.assignedMemberId)) ?? null),
      ),
      members: memberships.map((m) => ({
        id: String(m._id),
        displayName: m.displayName,
        role: m.role,
        status: m.status,
      })),
      myRole: membership.role,
      myMembershipId: String(membership._id),
      monthStatus: month?.status ?? "open",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    const { user } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    assertMonthKey(monthKey);
    const items = normalizeBazaarDutyCreate(
      createBazaarDutySchema.parse(await req.json()),
    );
    const lastDay = lastDayOfMonth(monthKey);
    for (const item of items) {
      if (!item.date.startsWith(`${monthKey}-`) || item.date > lastDay)
        throw new AppError(
          400,
          "DATE_MONTH_MISMATCH",
          "তারিখটি নির্বাচিত মাসের মধ্যে নয়",
        );
      if (!mongoose.Types.ObjectId.isValid(item.assignedMemberId))
        throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
    }

    const created = await withMongoTransaction(async (session) => {
      const month = await getOrCreateMonth(messId, monthKey, session);
      const ids = [...new Set(items.map((i) => i.assignedMemberId))];
      const found = await MessMembership.countDocuments({
        _id: { $in: ids },
        messId,
      }).session(session);
      if (found !== ids.length)
        throw new AppError(400, "MEMBER_NOT_IN_MESS", "কোনো সদস্য এই মেসের নন");

      const docs = await BazaarDuty.create(
        items.map((item) => ({
          messId,
          monthId: month._id,
          date: item.date,
          assignedMemberId: item.assignedMemberId,
          status: item.status ?? "scheduled",
          note: item.note ?? "",
          createdBy: user._id,
        })),
        { session },
      );
      for (const doc of docs) {
        await writeAuditLog(
          {
            messId,
            monthId: month._id,
            actorUserId: user._id,
            action: "BAZAAR_DUTY_CREATED",
            entityType: "BazaarDuty",
            entityId: doc._id,
            after: serializeBazaarDuty(doc),
          },
          session,
        );
      }
      return docs;
    });

    const names = await memberNameMap(
      messId,
      created.map((d) => d.assignedMemberId),
    );
    const duties = created.map((d) =>
      serializeBazaarDuty(d, names.get(String(d.assignedMemberId)) ?? null),
    );
    return NextResponse.json({ duties, duty: duties[0] ?? null }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
