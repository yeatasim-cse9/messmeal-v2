import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { serializeSubscription } from "@/lib/mess-serialize";
import { getEffectivePlan } from "@/lib/plans";
import { getPlatformConfig } from "@/lib/platform-config";
import { requireMessAccess } from "@/lib/rbac";
import { MessMembership } from "@/models/MessMembership";
import { Subscription } from "@/models/Subscription";

type Ctx = { params: Promise<{ messId: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { mess, membership } = await requireMessAccess(messId, undefined, req);
    const cfg = await getPlatformConfig();
    const [activeMemberCount, history] = await Promise.all([
      MessMembership.countDocuments({ messId, status: "active" }),
      Subscription.find({ messId }).sort({ createdAt: -1 }).limit(50),
    ]);
    return NextResponse.json({
      effectivePlan: getEffectivePlan(mess),
      plan: mess.plan,
      planExpiresAt: mess.planExpiresAt
        ? new Date(mess.planExpiresAt).toISOString()
        : null,
      myRole: membership.role,
      activeMemberCount,
      freeMemberLimit: cfg.freeMaxActiveMembers,
      pricing: { monthly: cfg.monthly, yearly: cfg.yearly },
      paymentNumbers: {
        bkash: cfg.bkashNumber,
        nagad: cfg.nagadNumber,
      },
      paymentNoteBn: cfg.paymentNoteBn,
      config: cfg,
      history: history.map(serializeSubscription),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
