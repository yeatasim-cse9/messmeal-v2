import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { canSeeInviteCode, serializeMembership, serializeMess } from "@/lib/mess-serialize";
import { rateLimitResponse } from "@/lib/rate-limit";
import { generateCode, requireMessAccess } from "@/lib/rbac";
import { Mess } from "@/models/Mess";
import { MessMembership } from "@/models/MessMembership";
import { mealSlotsSchema } from "@/lib/validators/meal";
import { resolveMessMealSlots } from "@/lib/meal-slots";

type Ctx = { params: Promise<{ messId: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { mess, membership } = await requireMessAccess(messId, undefined, req);
    const activeMemberCount = await MessMembership.countDocuments({ messId, status: "active" });
    return NextResponse.json({
      mess: serializeMess(mess, {
        role: membership.role,
        includeInviteCode: canSeeInviteCode(membership.role),
        activeMemberCount,
      }),
      membership: serializeMembership(membership),
      activeMemberCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  mealCutoffHour: z.number().int().min(0).max(23).optional(),
  mealSlots: mealSlotsSchema.optional(),
  regenerateInviteCode: z.literal(true).optional(),
}).refine((b) => b.name !== undefined || b.mealCutoffHour !== undefined || b.mealSlots !== undefined || b.regenerateInviteCode,
  { message: "কোনো পরিবর্তন দেওয়া হয়নি" });

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    const { user, mess, membership } = await requireMessAccess(messId, ["manager"], req);
    const body = patchSchema.parse(await req.json());
    const before = { name: mess.name, mealCutoffHour: mess.mealCutoffHour, mealSlots: resolveMessMealSlots(mess.mealSlots) };
    const updated = await withMongoTransaction(async (session) => {
      const update: Record<string, unknown> = {};
      if (body.name !== undefined) update.name = body.name;
      if (body.mealCutoffHour !== undefined) update.mealCutoffHour = body.mealCutoffHour;
      if (body.mealSlots !== undefined) update.mealSlots = body.mealSlots;
      if (body.regenerateInviteCode) {
        let code = generateCode(10);
        while (await Mess.exists({ inviteCode: code }).session(session)) code = generateCode(10);
        update.inviteCode = code;
      }
      const doc = await Mess.findByIdAndUpdate(messId, { $set: update }, { new: true, session });
      if (!doc) throw new AppError(404, "MESS_NOT_FOUND", "মেস পাওয়া যায়নি");
      await writeAuditLog(
        {
          messId: doc._id, actorUserId: user._id,
          action: body.mealSlots !== undefined ? "MEAL_SLOTS_UPDATED" : "MESS_UPDATED",
          entityType: "Mess", entityId: doc._id, before,
          after: { name: doc.name, mealCutoffHour: doc.mealCutoffHour, mealSlots: resolveMessMealSlots(doc.mealSlots), inviteCodeRegenerated: !!body.regenerateInviteCode },
        },
        session,
      );
      return doc;
    });
    const activeMemberCount = await MessMembership.countDocuments({ messId, status: "active" });
    return NextResponse.json({
      mess: serializeMess(updated, { role: membership.role, includeInviteCode: true, activeMemberCount }),
      membership: serializeMembership(membership),
      activeMemberCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Soft-archive the mess (manager only): sets archivedAt so the mess
 * disappears from lists/access/join while all data and audit history
 * are preserved. There is no hard delete.
 */
export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const limited = rateLimitResponse(req, "messes/archive", 10);
    if (limited) return limited;
    const { messId } = await ctx.params;
    const { user, mess } = await requireMessAccess(messId, ["manager"], req);
    await withMongoTransaction(async (session) => {
      const archivedAt = new Date();
      const doc = await Mess.findByIdAndUpdate(
        mess._id,
        { $set: { archivedAt } },
        { new: true, session },
      );
      if (!doc) throw new AppError(404, "MESS_NOT_FOUND", "মেস পাওয়া যায়নি");
      await writeAuditLog(
        {
          messId: doc._id, actorUserId: user._id, action: "MESS_ARCHIVED",
          entityType: "Mess", entityId: doc._id,
          before: { archivedAt: null },
          after: { archivedAt: archivedAt.toISOString() },
        },
        session,
      );
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
