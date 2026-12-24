import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { getDhakaMonthKey } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { canSeeInviteCode, serializeMembership, serializeMess } from "@/lib/mess-serialize";
import { assertCanAddMember } from "@/lib/plans";
import { getPlatformConfig } from "@/lib/platform-config";
import { Mess } from "@/models/Mess";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { rateLimitResponse } from "@/lib/rate-limit";

const joinSchema = z.object({
  code: z.string().trim().min(6).max(20),
  mode: z.enum(["auto", "invite", "claim"]).optional(),
});

export async function POST(req: Request) {
  try {
    const limited = rateLimitResponse(req, "messes/join", 15);
    if (limited) return limited;
    const user = await requireAuth(req);
    const body = joinSchema.parse(await req.json());
    const code = body.code.toUpperCase();
    const mode = body.mode ?? "auto";

    const cfg = await getPlatformConfig();
    const result = await withMongoTransaction(async (session) => {
      // 1) Claim code for a pre-added member.
      if (mode !== "invite") {
        const claim = await MessMembership.findOne({
          claimCode: code, status: "active", claimStatus: "unclaimed",
        }).session(session);
        if (claim) {
          const already = await MessMembership.exists({
            messId: claim.messId, userId: user._id, status: "active",
          }).session(session);
          if (already) throw new AppError(409, "ALREADY_MEMBER", "আপনি আগেই এই মেসের সদস্য");
          claim.userId = user._id;
          claim.claimStatus = "claimed";
          claim.claimCode = undefined;
          await claim.save({ session });
          const mess = await Mess.findOne({ _id: claim.messId, archivedAt: null }).session(session);
          if (!mess) throw new AppError(404, "INVALID_CODE", "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে");
          await Month.updateOne(
            { messId: mess._id, monthKey: getDhakaMonthKey(), status: "open" },
            { $addToSet: { memberIds: claim._id } },
            { session },
          );
          await writeAuditLog(
            { messId: mess._id, actorUserId: user._id, action: "MEMBERSHIP_CLAIMED",
              entityType: "MessMembership", entityId: claim._id },
            session,
          );
          return { mess, membership: claim };
        }
        if (mode === "claim") {
          throw new AppError(404, "INVALID_CODE", "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে");
        }
      }

      // 2) Mess invite code.
      const mess = await Mess.findOne({ inviteCode: code, archivedAt: null }).session(session);
      if (!mess) {
        throw new AppError(404, "INVALID_CODE", "কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে");
      }
      const already = await MessMembership.exists({
        messId: mess._id, userId: user._id, status: "active",
      }).session(session);
      if (already) throw new AppError(409, "ALREADY_MEMBER", "আপনি আগেই এই মেসের সদস্য");
      const activeCount = await MessMembership.countDocuments({
        messId: mess._id, status: "active",
      }).session(session);
      assertCanAddMember(mess, activeCount, cfg.freeMaxActiveMembers);
      const [membership] = await MessMembership.create(
        [{
          messId: mess._id, userId: user._id,
          displayName: user.name ?? user.email ?? "সদস্য",
          phone: user.phone, role: "member", status: "active", claimStatus: "claimed",
        }],
        { session },
      );
      if (!membership) throw new Error("membership create failed");
      await Month.updateOne(
        { messId: mess._id, monthKey: getDhakaMonthKey(), status: "open" },
        { $addToSet: { memberIds: membership._id } },
        { session },
      );
      await writeAuditLog(
        { messId: mess._id, actorUserId: user._id, action: "MEMBER_JOINED",
          entityType: "MessMembership", entityId: membership._id },
        session,
      );
      return { mess, membership };
    });

    const activeMemberCount = await MessMembership.countDocuments({
      messId: result.mess._id, status: "active",
    });
    return NextResponse.json({
      mess: serializeMess(result.mess, {
        role: result.membership.role,
        includeInviteCode: canSeeInviteCode(result.membership.role),
        activeMemberCount,
      }),
      membership: serializeMembership(result.membership),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
