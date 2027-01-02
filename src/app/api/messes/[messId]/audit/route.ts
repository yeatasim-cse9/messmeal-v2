import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUDIT_CATEGORIES,
  auditMonthFilter,
  auditActionsForCategory,
  getAuditMeta,
} from "@/lib/audit-format";
import { handleApiError } from "@/lib/errors";
import { requireMessAccess } from "@/lib/rbac";
import { AuditLog } from "@/models/AuditLog";
import { Month } from "@/models/Month";
import "@/models/User";
import { MONTH_KEY_REGEX } from "@/types/domain";

type Ctx = { params: Promise<{ messId: string }> };

const querySchema = z.object({
  category: z.enum(AUDIT_CATEGORIES).default("all"),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Read-only audit history. No POST/PATCH/DELETE exist on purpose:
 * the log is immutable and every active member may read it.
 * Cursor = "<createdAt ISO>|<id>" for stable (createdAt,_id) paging.
 */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const { messId } = await ctx.params;
    await requireMessAccess(messId, undefined, req);
    const params = Object.fromEntries(new URL(req.url).searchParams);
    const query = querySchema.parse(params);

    const filter: Record<string, unknown> = { messId };
    const and: Record<string, unknown>[] = [];
    if (query.category !== "all") {
      filter.action = { $in: auditActionsForCategory(query.category) };
    }
    if (query.monthKey) {
      const month = await Month.findOne({ messId, monthKey: query.monthKey })
        .select("_id")
        .lean();
      // Include monthId:null events (member added/left, mess created,
      // invite rotated, pro activated) created inside this Dhaka month.
      and.push(auditMonthFilter(month?._id ?? null, query.monthKey));
    }
    if (query.q) {
      const rx = new RegExp(escapeRegex(query.q), "i");
      and.push({ $or: [{ action: rx }, { entityType: rx }] });
    }
    if (and.length > 0) filter.$and = and;
    if (query.cursor) {
      const [iso, id] = query.cursor.split("|");
      const at = iso ? new Date(iso) : null;
      if (at && !Number.isNaN(at.getTime())) {
        const cursorClause = {
          $or: [
            { createdAt: { $lt: at } },
            ...(id && mongoose.Types.ObjectId.isValid(id)
              ? [{ createdAt: at, _id: { $lt: new mongoose.Types.ObjectId(id) } }]
              : []),
          ],
        };
        filter.$and = [...((filter.$and as unknown[]) ?? []), cursorClause];
      }
    }

    const docs = await AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(query.limit + 1)
      .populate("actorUserId", { name: 1, email: 1 })
      .lean();

    const hasMore = docs.length > query.limit;
    const page = hasMore ? docs.slice(0, query.limit) : docs;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? `${new Date(last.createdAt).toISOString()}|${String(last._id)}`
        : null;

    return NextResponse.json({
      items: page.map((d) => {
        const actor = d.actorUserId as unknown as
          | { _id?: unknown; name?: string; email?: string }
          | null;
        const meta = getAuditMeta(d.action);
        return {
          id: String(d._id),
          action: d.action,
          labelBn: meta.labelBn,
          category: meta.category,
          tone: meta.tone,
          entityType: d.entityType,
          entityId: String(d.entityId),
          actor: actor
            ? {
                id: actor._id ? String(actor._id) : null,
                name: actor.name ?? "অজানা",
                email: actor.email ?? "",
              }
            : null,
          before: d.before ?? null,
          after: d.after ?? null,
          createdAt: new Date(d.createdAt).toISOString(),
        };
      }),
      nextCursor,
      hasMore,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
