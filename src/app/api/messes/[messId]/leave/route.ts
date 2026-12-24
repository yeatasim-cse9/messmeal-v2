import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { assertCanLeaveMess } from "@/lib/mess-lifecycle";
import { requireMessAccess } from "@/lib/rbac";
import { MessMembership } from "@/models/MessMembership";

type Ctx = { params: Promise<{ messId: string }> };

/**
 * Member self-exit (soft-leave): membership becomes "left", history and
 * past-month accounting stay intact. The sole active manager is blocked
 * (409 LAST_MANAGER) so the mess is never orphaned.
 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { user, mess, membership } = await requireMessAccess(
      messId,
      ["manager", "co_manager", "member"],
      req,
    );

    await withMongoTransaction(async (session) => {
      if (membership.role === "manager") {
        const activeManagers = await MessMembership.countDocuments({
          messId: mess._id,
          role: "manager",
          status: "active",
        }).session(session);
        assertCanLeaveMess(membership.role, activeManagers);
      }
      membership.status = "left";
      membership.leftAt = new Date();
      await membership.save({ session });
      await writeAuditLog(
        {
          messId: mess._id,
          actorUserId: user._id,
          action: "MEMBER_LEFT",
          entityType: "MessMembership",
          entityId: membership._id,
          before: { status: "active", role: membership.role },
          after: { status: "left", leftAt: membership.leftAt.toISOString() },
        },
        session,
      );
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
