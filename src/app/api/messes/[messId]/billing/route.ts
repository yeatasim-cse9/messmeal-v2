import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { serializeSubscription } from "@/lib/mess-serialize";
import { PLAN_LIMITS, PRO_PRICING, getEffectivePlan } from "@/lib/plans";
import { requireMessAccess } from "@/lib/rbac";
import { MessMembership } from "@/models/MessMembership";
import { Subscription } from "@/models/Subscription";

type Ctx = { params: Promise<{ messId: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { mess, membership } = await requireMessAccess(messId, undefined, req);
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
      freeMemberLimit: PLAN_LIMITS.free.maxActiveMembers,
      pricing: PRO_PRICING,
      paymentNumbers: {
        bkash: process.env.NEXT_PUBLIC_PAYMENT_BKASH_NUMBER ?? "",
        nagad: process.env.NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER ?? "",
      },
      history: history.map(serializeSubscription),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
