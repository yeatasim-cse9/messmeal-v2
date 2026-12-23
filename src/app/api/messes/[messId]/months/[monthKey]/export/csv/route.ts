import { formatMonthLabelBn } from "@/lib/date";
import { AppError, handleApiError } from "@/lib/errors";
import { buildMonthlySummaryCsv } from "@/lib/export";
import { requireMessAccess } from "@/lib/rbac";
import { getMonthSummary } from "@/services/month-summary.service";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string; monthKey: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId, monthKey } = await ctx.params;
    if (!MONTH_KEY_REGEX.test(monthKey)) {
      throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
    }
    const { mess } = await requireMessAccess(messId, undefined, req);
    const summary = await getMonthSummary(messId, monthKey);
    const csv = buildMonthlySummaryCsv({
      messName: mess.name,
      monthKey,
      monthLabel: formatMonthLabelBn(monthKey),
      ledger: summary.ledger,
    });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="messmeal-${monthKey}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
