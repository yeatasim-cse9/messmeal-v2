import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireSuperAdmin } from "@/lib/admin";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeSubscription } from "@/lib/mess-serialize";
import { computeProValidUntil, type BillingCycle } from "@/lib/plans";
import { getPlatformConfig } from "@/lib/platform-config";
import { adminPaymentDecisionSchema } from "@/lib/validators/billing";
import { Mess } from "@/models/Mess";
import { Subscription } from "@/models/Subscription";

type Ctx = { params: Promise<{ subscriptionId: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const admin = await requireSuperAdmin(req);
    const { subscriptionId } = await ctx.params;
    if (!mongoose.Types.ObjectId.isValid(subscriptionId)) {
      throw new AppError(400, "INVALID_ID", "রিকোয়েস্টের আইডি সঠিক নয়");
    }
    const body = adminPaymentDecisionSchema.parse(await req.json());
    const cfg = await getPlatformConfig();

    const subscription = await withMongoTransaction(async (session) => {
      const doc = await Subscription.findById(subscriptionId).session(session);
      if (!doc) throw new AppError(404, "NOT_FOUND", "রিকোয়েস্ট পাওয়া যায়নি");
      if (doc.status !== "pending") {
        throw new AppError(
          409,
          "ALREADY_PROCESSED",
          "এই রিকোয়েস্টটি ইতিমধ্যেই প্রসেস করা হয়েছে",
        );
      }
      const raw = { ...((doc.rawPayload ?? {}) as Record<string, unknown>) };
      const now = new Date();

      if (body.decision === "approve") {
        const mess = await Mess.findById(doc.messId).session(session);
        if (!mess) throw new AppError(404, "MESS_NOT_FOUND", "মেস পাওয়া যায়নি");
        const cycle: BillingCycle =
          raw.billingCycle === "yearly" ? "yearly" : "monthly";
        // Honour the duration quoted at request time (stored in
        // rawPayload); older requests without it use the current config.
        const storedDays = raw.durationDays;
        const durationDays =
          typeof storedDays === "number" &&
          Number.isInteger(storedDays) &&
          storedDays >= 1 &&
          storedDays <= 3650
            ? storedDays
            : cfg[cycle].durationDays;
        const validUntil = computeProValidUntil(
          mess.planExpiresAt ?? null,
          durationDays,
          now,
        );
        doc.status = "active";
        doc.validFrom = now;
        doc.validUntil = validUntil;
        doc.rawPayload = { ...raw, approvedBy: admin.email, note: body.note };
        await doc.save({ session });
        mess.plan = "pro";
        mess.planExpiresAt = validUntil;
        await mess.save({ session });
        await writeAuditLog(
          {
            messId: mess._id,
            actorUserId: admin._id,
            action: "PRO_PLAN_ACTIVATED",
            entityType: "Subscription",
            entityId: doc._id,
            after: {
              billingCycle: cycle,
              durationDays,
              amountPaisa: doc.amountPaisa,
              validUntil: validUntil.toISOString(),
            },
          },
          session,
        );
      } else {
        doc.status = "failed";
        doc.rawPayload = { ...raw, rejectedBy: admin.email, note: body.note };
        await doc.save({ session });
        await writeAuditLog(
          {
            messId: doc.messId,
            actorUserId: admin._id,
            action: "PRO_UPGRADE_REJECTED",
            entityType: "Subscription",
            entityId: doc._id,
            after: { amountPaisa: doc.amountPaisa, note: body.note },
          },
          session,
        );
      }
      return doc;
    });

    return NextResponse.json({
      ok: true,
      subscription: serializeSubscription(subscription),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
