import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { rateLimitResponse } from "@/lib/rate-limit";
import { generateCode, requireMessAccess } from "@/lib/rbac";
import { Mess } from "@/models/Mess";

type Ctx = { params: Promise<{ messId: string }> };

/**
 * Rotate the mess invite code (manager/co-manager). The old link stops
 * working immediately — used when an invite link leaks.
 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const limited = rateLimitResponse(req, "messes/invite-rotate", 10);
    if (limited) return limited;
    const { messId } = await ctx.params;
    const { user, mess } = await requireMessAccess(
      messId,
      ["manager", "co_manager"],
      req,
    );

    const inviteCode = await withMongoTransaction(async (session) => {
      let code = generateCode(10);
      while (await Mess.exists({ inviteCode: code }).session(session)) {
        code = generateCode(10);
      }
      const doc = await Mess.findByIdAndUpdate(
        mess._id,
        { $set: { inviteCode: code } },
        { new: true, session },
      );
      if (!doc) throw new AppError(404, "MESS_NOT_FOUND", "মেস পাওয়া যায়নি");
      await writeAuditLog(
        {
          messId: doc._id,
          actorUserId: user._id,
          action: "INVITE_CODE_ROTATED",
          entityType: "Mess",
          entityId: doc._id,
          after: { inviteCodeRotated: true },
        },
        session,
      );
      return doc.inviteCode;
    });

    return NextResponse.json({ inviteCode });
  } catch (err) {
    return handleApiError(err);
  }
}
