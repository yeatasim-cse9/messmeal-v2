import { handleApiError } from "@/lib/errors";
import { requireMessAccess } from "@/lib/rbac";
import { BakiPayment } from "@/models/BakiPayment";
import { Bill } from "@/models/Bill";
import { Deposit } from "@/models/Deposit";
import { Expense } from "@/models/Expense";
import { MealEntry } from "@/models/MealEntry";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";

type Ctx = { params: Promise<{ messId: string }> };

/** Strip internal user references / secrets from a lean document. */
function clean(doc: object, drop: string[]) {
  const out: Record<string, unknown> = { ...(doc) };
  for (const key of drop) delete out[key];
  return out;
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { mess } = await requireMessAccess(messId, ["manager"], req);

    const [memberships, months, meals, expenses, bakiPayments, bills, deposits] =
      await Promise.all([
        MessMembership.find({ messId }).lean(),
        Month.find({ messId }).lean(),
        MealEntry.find({ messId }).lean(),
        Expense.find({ messId }).lean(),
        BakiPayment.find({ messId }).lean(),
        Bill.find({ messId }).lean(),
        Deposit.find({ messId }).lean(),
      ]);

    const backup = {
      version: 3,
      exportedAt: new Date().toISOString(),
      mess: {
        id: String(mess._id),
        name: mess.name,
        currency: mess.currency,
        plan: mess.plan,
        mealCutoffHour: mess.mealCutoffHour,
      },
      memberships: memberships.map((m) =>
        clean(m, ["userId", "claimCode", "__v"]),
      ),
      months: months.map((m) =>
        clean(m, ["closedBy", "__v"]),
      ),
      meals: meals.map((m) =>
        clean(m, ["updatedBy", "__v"]),
      ),
      expenses: expenses.map((e) =>
        clean(e, ["createdBy", "__v"]),
      ),
      bakiPayments: bakiPayments.map((p) =>
        clean(p, ["createdBy", "__v"]),
      ),
      bills: bills.map((b) =>
        clean(b, ["createdBy", "__v"]),
      ),
      deposits: deposits.map((d) =>
        clean(d, ["createdBy", "verifiedBy", "__v"]),
      ),
    };

    return new Response(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="messmeal-backup-v3.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
