import "server-only";
import type { ClientSession, Types } from "mongoose";
import { AuditLog } from "@/models/AuditLog";

export interface WriteAuditLogParams {
  messId: Types.ObjectId | string;
  monthId?: Types.ObjectId | string | null;
  actorUserId: Types.ObjectId | string;
  action: string;
  entityType: string;
  entityId: Types.ObjectId | string;
  before?: unknown;
  after?: unknown;
}

export async function writeAuditLog(params: WriteAuditLogParams, session?: ClientSession) {
  const [doc] = await AuditLog.create(
    [{ ...params, monthId: params.monthId ?? null }],
    session ? { session } : {},
  );
  return doc;
}
