import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { serializeSubscription } from "@/lib/mess-serialize";
import "@/models/Mess";
import { Subscription } from "@/models/Subscription";

const querySchema = z.object({
  status: z.enum(["pending", "active", "failed", "all"]).default("pending"),
});

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const { status } = querySchema.parse({
      status: searchParams.get("status") ?? undefined,
    });
    const filter = status === "all" ? {} : { status };
    const docs = await Subscription.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate("messId", "name plan planExpiresAt");
    const items = docs.map((doc) => {
      const mess = doc.messId as unknown as {
        _id: unknown;
        name?: string;
        plan?: string;
        planExpiresAt?: Date | null;
      } | null;
      return {
        ...serializeSubscription(doc),
        mess: mess
          ? {
              id: String(mess._id),
              name: mess.name ?? "",
              plan: mess.plan ?? "free",
              planExpiresAt: mess.planExpiresAt
                ? new Date(mess.planExpiresAt).toISOString()
                : null,
            }
          : null,
      };
    });
    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}
