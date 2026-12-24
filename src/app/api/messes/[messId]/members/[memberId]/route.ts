import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { getDhakaMonthKey } from "@/lib/date";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeMembership } from "@/lib/mess-serialize";
import { assertCanAddMember } from "@/lib/plans";
import { getPlatformConfig } from "@/lib/platform-config";
import { generateCode, requireMessAccess } from "@/lib/rbac";
import { updateMemberSchema } from "@/lib/validators/member";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";

type Ctx = { params: Promise<{ messId: string; memberId: string }> };

async function loadTarget(messId: string, memberId: string, session?: mongoose.ClientSession) {
  if (!mongoose.Types.ObjectId.isValid(memberId)) {
    throw new AppError(400, "INVALID_MEMBER_ID", "সদস্যের আইডি সঠিক নয়");
  }
  const target = await MessMembership.findOne({ _id: memberId, messId }).session(
    session ?? null,
  );
  if (!target) throw new AppError(404, "MEMBER_NOT_FOUND", "সদস্য পাওয়া যায়নি");
  return target;
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId, memberId } = await ctx.params;
    const { user, mess, membership } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );
    const body = updateMemberSchema.parse(await req.json());
    const managerOnly =
      body.action === "transfer_manager" ||
      body.action === "reactivate" ||
      body.role !== undefined;
    if (managerOnly && membership.role !== "manager") {
      throw new AppError(403, "INSUFFICIENT_ROLE", "এই কাজের অনুমতি আপনার নেই");
    }

    const cfg =
      body.action === "reactivate" ? await getPlatformConfig() : null;
    const member = await withMongoTransaction(async (session) => {
      const target = await loadTarget(messId, memberId, session);
      const before = {
        displayName: target.displayName, phone: target.phone ?? null,
        role: target.role, status: target.status, claimStatus: target.claimStatus,
      };

      if (body.action === "transfer_manager") {
        if (target.status !== "active" || target.claimStatus !== "claimed") {
          throw new AppError(
            400, "INVALID_HANDOVER_TARGET",
            "শুধু অ্যাকাউন্ট লিংক করা সক্রিয় সদস্যকে ম্যানেজার বানানো যাবে",
          );
        }
        target.role = "manager";
        await target.save({ session });
        membership.role = "member";
        await membership.save({ session });
        await writeAuditLog(
          {
            messId, actorUserId: user._id, action: "MANAGER_TRANSFERRED",
            entityType: "MessMembership", entityId: target._id,
            before, after: { role: "manager", previousManagerId: String(membership._id) },
          },
          session,
        );
        return target;
      }

      if (body.action === "reactivate") {
        const activeCount = await MessMembership.countDocuments(
          { messId, status: "active" },
          { session },
        );
        assertCanAddMember(mess, activeCount, cfg?.freeMaxActiveMembers);
        target.status = "active";
        target.leftAt = null;
        await target.save({ session });
        await Month.updateOne(
          { messId, monthKey: getDhakaMonthKey(), status: "open" },
          { $addToSet: { memberIds: target._id } },
          { session },
        );
        await writeAuditLog(
          {
            messId, actorUserId: user._id, action: "MEMBER_REACTIVATED",
            entityType: "MessMembership", entityId: target._id, before,
            after: { status: "active" },
          },
          session,
        );
        return target;
      }

      if (body.action === "regenerate_claim_code") {
        if (target.claimStatus !== "unclaimed") {
          throw new AppError(400, "ALREADY_CLAIMED", "এই সদস্যের অ্যাকাউন্ট আগেই লিংক করা আছে");
        }
        let claimCode = generateCode(8);
        while (await MessMembership.exists({ claimCode }).session(session)) {
          claimCode = generateCode(8);
        }
        target.claimCode = claimCode;
        await target.save({ session });
        await writeAuditLog(
          {
            messId, actorUserId: user._id, action: "CLAIM_CODE_REGENERATED",
            entityType: "MessMembership", entityId: target._id, before,
            after: { claimStatus: target.claimStatus },
          },
          session,
        );
        return target;
      }

      // Regular profile update.
      if (body.displayName !== undefined) target.displayName = body.displayName;
      if (body.phone !== undefined) target.phone = body.phone || undefined;
      if (body.role !== undefined) target.role = body.role;
      await target.save({ session });
      await writeAuditLog(
        {
          messId, actorUserId: user._id, action: "MEMBER_UPDATED",
          entityType: "MessMembership", entityId: target._id, before,
          after: {
            displayName: target.displayName, phone: target.phone ?? null,
            role: target.role, status: target.status, claimStatus: target.claimStatus,
          },
        },
        session,
      );
      return target;
    });

    return NextResponse.json({
      member: serializeMembership(member, { includeClaimCode: true }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { messId, memberId } = await ctx.params;
    const { user } = await requireMessAccess(messId, ["manager"], req);
    const member = await withMongoTransaction(async (session) => {
      const target = await loadTarget(messId, memberId, session);
      if (target.role === "manager" && target.status === "active") {
        const managers = await MessMembership.countDocuments(
          { messId, role: "manager", status: "active" },
          { session },
        );
        if (managers <= 1) {
          throw new AppError(
            409, "LAST_MANAGER",
            "নিজেকে সরানোর আগে অন্য কাউকে ম্যানেজার বানান",
          );
        }
      }
      // Soft-delete only — historical meals/expenses/bills/deposits stay.
      target.status = "left";
      target.leftAt = new Date();
      await target.save({ session });
      await writeAuditLog(
        {
          messId, actorUserId: user._id, action: "MEMBER_LEFT",
          entityType: "MessMembership", entityId: target._id,
          after: { status: "left", leftAt: target.leftAt.toISOString() },
        },
        session,
      );
      return target;
    });
    return NextResponse.json({ member: serializeMembership(member) });
  } catch (err) {
    return handleApiError(err);
  }
}
