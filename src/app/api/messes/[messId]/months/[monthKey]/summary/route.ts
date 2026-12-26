import { NextResponse } from "next/server";
import { AppError, handleApiError } from "@/lib/errors";
import { requireMessAccess } from "@/lib/rbac";
import { getMonthSummary } from "@/services/month-summary.service";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    // All roles may view the summary.
    const { membership } = await requireMessAccess(messId, undefined, req);
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const summary = await getMonthSummary(messId, monthKey);
    return NextResponse.json({ ...summary, myMembershipId: String(membership._id) });
  } catch (err) {
    return handleApiError(err);
  }
}
