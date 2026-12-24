import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { takaToPaisa } from "@/lib/money";
import { assertCanAddMember } from "@/lib/plans";
import { getPlatformConfig } from "@/lib/platform-config";
import { generateCode, getOrCreateMonth, requireMessAccess } from "@/lib/rbac";
import {
  legacyV2BackupSchema,
  mapLegacyDepositMethod,
  mapLegacyMealCountToSlots,
  type LegacyV2Backup,
} from "@/lib/validators/legacy-import";
import { Bill } from "@/models/Bill";
import { Deposit } from "@/models/Deposit";
import { Expense } from "@/models/Expense";
import { MealEntry } from "@/models/MealEntry";
import { MessMembership } from "@/models/MessMembership";
import { Month } from "@/models/Month";
import { rateLimitResponse } from "@/lib/rate-limit";

type Ctx = { params: Promise<{ messId: string }> };

const MAX_BYTES = 2 * 1024 * 1024;

function previewCounts(backup: LegacyV2Backup, existingNames: Set<string>) {
  let mealsCount = 0;
  let expensesCount = 0;
  let billsCount = 0;
  let depositsCount = 0;
  for (const month of Object.values(backup.months)) {
    mealsCount += month.meals.length;
    expensesCount += month.expenses.length;
    billsCount += month.bills.length;
    depositsCount += month.deposits.length;
  }
  const matched = backup.members.filter((m) =>
    existingNames.has(m.name.trim().toLowerCase()),
  ).length;
  return {
    membersToAdd: backup.members.length - matched,
    existingMembersMatched: matched,
    monthsCount: Object.keys(backup.months).length,
    mealsCount,
    expensesCount,
    billsCount,
    depositsCount,
  };
}

export async function POST(req: Request, ctx: Ctx) {
  try {
    const limited = rateLimitResponse(req, "import/legacy-v2", 5);
    if (limited) return limited;
    const { messId } = await ctx.params;
    const { user, mess } = await requireMessAccess(messId, ["manager"], req);

    const text = await req.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BYTES) {
      throw new AppError(413, "PAYLOAD_TOO_LARGE", "ফাইলটি ২ MB-এর বেশি বড়");
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new AppError(400, "INVALID_JSON", "ফাইলটি সঠিক JSON নয়");
    }
    const backup = legacyV2BackupSchema.parse(raw);
    const dryRun = new URL(req.url).searchParams.get("dryRun") === "true";

    const existing = await MessMembership.find({ messId, status: "active" })
      .select("_id displayName")
      .lean();
    const existingNames = new Set(
      existing.map((m) => m.displayName.trim().toLowerCase()),
    );
    const preview = previewCounts(backup, existingNames);
    if (dryRun) {
      return NextResponse.json({ dryRun: true, preview });
    }

    const cfg = await getPlatformConfig();
    const result = await withMongoTransaction(async (session) => {
      // Plan limit against the resulting total active member count.
      if (preview.membersToAdd > 0) {
        assertCanAddMember(
          mess,
          existing.length + preview.membersToAdd - 1,
          cfg.freeMaxActiveMembers,
        );
      }

      const byName = new Map(
        existing.map((m) => [m.displayName.trim().toLowerCase(), m._id]),
      );
      const idMap = new Map<string, (typeof existing)[number]["_id"]>();
      let membersAdded = 0;
      for (const member of backup.members) {
        const key = member.name.trim().toLowerCase();
        const found = byName.get(key);
        if (found) {
          idMap.set(member.id, found);
          continue;
        }
        let claimCode = generateCode(8);
        while (
          await MessMembership.exists({ claimCode }).session(session)
        ) {
          claimCode = generateCode(8);
        }
        const [created] = await MessMembership.create(
          [
            {
              messId,
              userId: null,
              displayName: member.name.trim(),
              phone: member.phone || undefined,
              role: "member",
              status: "active",
              claimStatus: "unclaimed",
              claimCode,
              joinedAt: member.joined
                ? new Date(`${member.joined}T00:00:00+06:00`)
                : new Date(),
            },
          ],
          { session },
        );
        if (!created) throw new Error("member create failed");
        byName.set(key, created._id);
        idMap.set(member.id, created._id);
        membersAdded += 1;
      }

      const counts = {
        membersAdded,
        monthsImported: 0,
        mealsUpserted: 0,
        expensesInserted: 0,
        billsInserted: 0,
        depositsInserted: 0,
        skippedMonths: [] as string[],
        skippedEntries: 0,
      };

      for (const monthKey of Object.keys(backup.months).sort()) {
        const legacyMonth = backup.months[monthKey];
        if (!legacyMonth) continue;
        const existingMonth = await Month.findOne({ messId, monthKey })
          .session(session)
          .lean();
        if (existingMonth?.status === "locked") {
          counts.skippedMonths.push(monthKey);
          continue;
        }
        const month = await getOrCreateMonth(messId, monthKey, session);
        await Month.updateOne(
          { _id: month._id },
          { $addToSet: { memberIds: { $each: [...idMap.values()] } } },
          { session },
        );
        counts.monthsImported += 1;

        for (const meal of legacyMonth.meals) {
          const memberId = idMap.get(meal.memberId);
          if (!memberId || !meal.date.startsWith(`${monthKey}-`)) {
            counts.skippedEntries += 1;
            continue;
          }
          const slots = mapLegacyMealCountToSlots(meal.count);
          await MealEntry.findOneAndUpdate(
            { messId, monthId: month._id, memberId, date: meal.date },
            {
              $set: {
                ...slots,
                totalMeals:
                  slots.breakfast +
                  slots.lunch +
                  slots.dinner +
                  slots.guestMeals,
                updatedBy: user._id,
              },
              $setOnInsert: { messId, monthId: month._id, memberId, date: meal.date },
            },
            { upsert: true, session },
          );
          counts.mealsUpserted += 1;
        }

        for (const expense of legacyMonth.expenses) {
          if (!expense.date.startsWith(`${monthKey}-`)) {
            counts.skippedEntries += 1;
            continue;
          }
          const payer = expense.paidBy ? idMap.get(expense.paidBy) : undefined;
          const source =
            expense.source === "personal" && !payer
              ? "shared"
              : expense.source;
          const amountPaisa = takaToPaisa(expense.amount);
          const dupe = await Expense.exists({
            messId,
            monthId: month._id,
            date: expense.date,
            desc: expense.desc,
            amountPaisa,
            source,
            isDeleted: false,
          }).session(session);
          if (dupe) continue;
          await Expense.create(
            [
              {
                messId,
                monthId: month._id,
                date: expense.date,
                desc: expense.desc,
                category: expense.category,
                source,
                paidByMemberId: source === "personal" ? payer : null,
                amountPaisa,
                bakiPaidPaisa: 0,
                createdBy: user._id,
              },
            ],
            { session },
          );
          counts.expensesInserted += 1;
        }

        for (const bill of legacyMonth.bills) {
          const amountPaisa = takaToPaisa(bill.amount);
          const date = `${monthKey}-01`;
          const dupe = await Bill.exists({
            messId,
            monthId: month._id,
            date,
            name: bill.name,
            amountPaisa,
            isDeleted: false,
          }).session(session);
          if (dupe) continue;
          await Bill.create(
            [
              {
                messId,
                monthId: month._id,
                date,
                name: bill.name,
                amountPaisa,
                paidByMemberId: bill.paidBy
                  ? (idMap.get(bill.paidBy) ?? null)
                  : null,
                splitAmongMemberIds: [],
                createdBy: user._id,
              },
            ],
            { session },
          );
          counts.billsInserted += 1;
        }

        for (const deposit of legacyMonth.deposits) {
          const memberId = idMap.get(deposit.memberId);
          if (!memberId || !deposit.date.startsWith(`${monthKey}-`)) {
            counts.skippedEntries += 1;
            continue;
          }
          const amountPaisa = takaToPaisa(deposit.amount);
          const method = mapLegacyDepositMethod(deposit.method);
          const dupe = await Deposit.exists({
            messId,
            monthId: month._id,
            memberId,
            date: deposit.date,
            amountPaisa,
            method,
            isDeleted: false,
          }).session(session);
          if (dupe) continue;
          await Deposit.create(
            [
              {
                messId,
                monthId: month._id,
                memberId,
                date: deposit.date,
                amountPaisa,
                method,
                trxId: "",
                status: "verified",
                verifiedBy: user._id,
                createdBy: user._id,
              },
            ],
            { session },
          );
          counts.depositsInserted += 1;
        }
      }

      await writeAuditLog(
        {
          messId,
          actorUserId: user._id,
          action: "LEGACY_V2_IMPORTED",
          entityType: "Mess",
          entityId: mess._id,
          after: counts,
        },
        session,
      );
      return counts;
    });

    return NextResponse.json({ ok: true, preview, result });
  } catch (err) {
    return handleApiError(err);
  }
}
