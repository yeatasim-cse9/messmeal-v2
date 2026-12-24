import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { getDhakaMonthKey } from "@/lib/date";
import { connectDB, withMongoTransaction } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { canSeeInviteCode, serializeMembership, serializeMess } from "@/lib/mess-serialize";
import {
  MAX_MANAGED_MESSES,
  assertMessCreationCap,
} from "@/lib/mess-lifecycle";
import { rateLimitResponse } from "@/lib/rate-limit";
import { generateCode, getOrCreateMonth } from "@/lib/rbac";
import { Mess } from "@/models/Mess";
import { MessMembership } from "@/models/MessMembership";

export async function GET(req: Request) {
  try {
    const user = await requireAuth(req);
    await connectDB();
    const memberships = await MessMembership.find({ userId: user._id, status: "active" });
    const messIds = memberships.map((m) => m.messId);
    const [messes, counts] = await Promise.all([
      Mess.find({ _id: { $in: messIds }, archivedAt: null }),
      MessMembership.aggregate<{ _id: unknown; count: number }>([
        { $match: { messId: { $in: messIds }, status: "active" } },
        { $group: { _id: "$messId", count: { $sum: 1 } } },
      ]),
    ]);
    const countByMess = new Map(counts.map((c) => [String(c._id), c.count]));
    const roleByMess = new Map(memberships.map((m) => [String(m.messId), m.role]));
    return NextResponse.json({
      messes: messes.map((mess) => {
        const role = roleByMess.get(String(mess._id));
        return serializeMess(mess, {
          role,
          includeInviteCode: role ? canSeeInviteCode(role) : false,
          activeMemberCount: countByMess.get(String(mess._id)) ?? 0,
        });
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(60),
  mealCutoffHour: z.number().int().min(0).max(23).optional(),
});

export async function POST(req: Request) {
  try {
    const limited = rateLimitResponse(req, "messes/create", 10);
    if (limited) return limited;
    const user = await requireAuth(req);
    const body = createSchema.parse(await req.json());
    // Anti-spam cap: at most MAX_MANAGED_MESSES active (non-archived)
    // messes per manager, protecting the free Atlas cluster.
    await connectDB();
    const managed = await MessMembership.find({
      userId: user._id, role: "manager", status: "active",
    }).select("messId");
    if (managed.length >= MAX_MANAGED_MESSES) {
      const activeManaged = await Mess.countDocuments({
        _id: { $in: managed.map((m) => m.messId) },
        archivedAt: null,
      });
      assertMessCreationCap(activeManaged);
    }
    const result = await withMongoTransaction(async (session) => {
      const [mess] = await Mess.create(
        [{
          name: body.name,
          inviteCode: generateCode(10),
          mealCutoffHour: body.mealCutoffHour ?? 22,
          createdBy: user._id,
        }],
        { session },
      );
      if (!mess) throw new Error("mess create failed");
      const [membership] = await MessMembership.create(
        [{
          messId: mess._id,
          userId: user._id,
          displayName: user.name ?? user.email ?? "ম্যানেজার",
          phone: user.phone,
          role: "manager",
          status: "active",
          claimStatus: "claimed",
        }],
        { session },
      );
      if (!membership) throw new Error("membership create failed");
      const month = await getOrCreateMonth(mess._id, getDhakaMonthKey(), session);
      await writeAuditLog(
        {
          messId: mess._id, monthId: month._id, actorUserId: user._id,
          action: "MESS_CREATED", entityType: "Mess", entityId: mess._id,
          after: { name: mess.name },
        },
        session,
      );
      return { mess, membership };
    });
    return NextResponse.json(
      {
        mess: serializeMess(result.mess, { includeInviteCode: true, role: "manager", activeMemberCount: 1 }),
        membership: serializeMembership(result.membership),
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
