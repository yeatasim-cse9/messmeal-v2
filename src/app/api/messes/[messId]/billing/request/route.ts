import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { withMongoTransaction } from "@/lib/db";
import { AppError, handleApiError } from "@/lib/errors";
import { serializeSubscription } from "@/lib/mess-serialize";
import { getPlatformConfig } from "@/lib/platform-config";
import { requireMessAccess } from "@/lib/rbac";
import { upgradeRequestSchema } from "@/lib/validators/billing";
import { Subscription } from "@/models/Subscription";
import { rateLimitResponse } from "@/lib/rate-limit";

type Ctx = { params: Promise<{ messId: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const limited = rateLimitResponse(req, "billing/request", 10);
    if (limited) return limited;
    const { messId } = await ctx.params;
    const { user, mess } = await requireMessAccess(messId, ["manager"], req);
    const body = upgradeRequestSchema.parse(await req.json());
    const trxId = body.trxId.toUpperCase();
    const cfg = await getPlatformConfig();
    const pricing = cfg[body.billingCycle];

    const subscription = await withMongoTransaction(async (session) => {
      const pending = await Subscription.exists({
        messId,
        status: "pending",
      }).session(session);
      if (pending) {
        throw new AppError(
          409,
          "PENDING_REQUEST_EXISTS",
          "আপনার একটি পেমেন্ট রিকোয়েস্ট ইতিমধ্যেই যাচাইয়ের অপেক্ষায় আছে",
        );
      }
      const duplicate = await Subscription.exists({ trxId }).session(session);
      if (duplicate) {
        throw new AppError(
          409,
          "DUPLICATE_TRXID",
          "এই TrxID ইতিমধ্যেই ব্যবহার করা হয়েছে",
        );
      }
      const now = new Date();
      const [doc] = await Subscription.create(
        [
          {
            messId: mess._id,
            plan: "pro",
            gateway: "manual",
            trxId,
            amountPaisa: pricing.amountPaisa,
            status: "pending",
            validFrom: now,
            validUntil: now,
            rawPayload: {
              billingCycle: body.billingCycle,
              durationDays: pricing.durationDays,
              method: body.method,
              senderPhone: body.senderPhone,
              requestedByUserId: String(user._id),
              requestedByName: user.name,
              requestedByEmail: user.email,
            },
          },
        ],
        { session },
      );
      if (!doc) throw new AppError(500, "REQUEST_FAILED", "রিকোয়েস্ট তৈরি করা যায়নি");
      await writeAuditLog(
        {
          messId: mess._id,
          actorUserId: user._id,
          action: "PRO_UPGRADE_REQUESTED",
          entityType: "Subscription",
          entityId: doc._id,
          after: {
            billingCycle: body.billingCycle,
            durationDays: pricing.durationDays,
            method: body.method,
            amountPaisa: pricing.amountPaisa,
            trxId,
          },
        },
        session,
      );
      return doc;
    });

    return NextResponse.json(
      { subscription: serializeSubscription(subscription) },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
