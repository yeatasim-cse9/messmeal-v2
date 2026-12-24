import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { getDhakaMonthKey } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { canSeeInviteCode, serializeMembership } from "@/lib/mess-serialize";
import { assertCanAddMember } from "@/lib/plans";
import { getPlatformConfig } from "@/lib/platform-config";
import { generateCode, requireMessAccess } from "@/lib/rbac";
import { createMemberSchema } from "@/lib/validators/member";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";

type Ctx = { params: Promise<{ messId: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { mess, membership } = await requireMessAccess(messId, undefined, req);
    const includeLeft = new URL(req.url).searchParams.get("includeLeft") === "true";
    const members = await MessMembership.find({
      messId,
      ...(includeLeft ? {} : { status: "active" }),
    }).sort({ status: 1, joinedAt: 1 });
    const privileged = canSeeInviteCode(membership.role);
    return NextResponse.json({
      members: members.map((m) =>
        serializeMembership(m, { includeClaimCode: privileged }),
      ),
      messInviteCode: privileged ? mess.inviteCode : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { user, mess, membership } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    const body = createMemberSchema.parse(await req.json());
    if (body.role === "co_manager" && membership.role !== "manager") {
      throw new AppError(403, "INSUFFICIENT_ROLE", "শুধু ম্যানেজার কো-ম্যানেজার বানাতে পারেন");
    }
    const cfg = await getPlatformConfig();
    const member = await withMongoTransaction(async (session) => {
      const activeCount = await MessMembership.countDocuments(
        { messId, status: "active" },
        { session },
      );
      assertCanAddMember(mess, activeCount, cfg.freeMaxActiveMembers);
      const duplicate = await MessMembership.findOne({
        messId,
        status: "active",
        displayName: { $regex: `^${body.displayName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
      }).session(session);
      if (duplicate) {
        throw new AppError(409, "DUPLICATE_MEMBER", "এই নামে একজন সক্রিয় সদস্য আগেই আছেন");
      }
      let claimCode = generateCode(8);
      while (await MessMembership.exists({ claimCode }).session(session)) {
        claimCode = generateCode(8);
      }
      const [created] = await MessMembership.create(
        [
          {
            messId,
            userId: null,
            displayName: body.displayName,
            phone: body.phone || undefined,
            role: body.role,
            status: "active",
            claimStatus: "unclaimed",
            claimCode,
          },
        ],
        { session },
      );
      if (!created) throw new Error("member create failed");
      await Month.updateOne(
        { messId, monthKey: getDhakaMonthKey(), status: "open" },
        { $addToSet: { memberIds: created._id } },
        { session },
      );
      await writeAuditLog(
        {
          messId, actorUserId: user._id, action: "MEMBER_ADDED",
          entityType: "MessMembership", entityId: created._id,
          after: { displayName: created.displayName, role: created.role },
        },
        session,
      );
      return created;
    });
    return NextResponse.json(
      { member: serializeMembership(member, { includeClaimCode: true }) },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
