import "server-only";
import { randomBytes } from "node:crypto";
import mongoose, { type ClientSession, type HydratedDocument } from "mongoose";
import { requireAuth, type UserDocument } from "./auth";
import { connectDB } from "./db";
import { AppError } from "./errors";
import { Mess, type IMess } from "@/models/Mess";
import { MessMembership, type IMessMembership } from "@/models/MessMembership";
import { Month, type IMonth } from "@/models/Month";
import { MONTH_KEY_REGEX, type MessRole } from "@/types/domain";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Cryptographically secure, unambiguous (no 0/O/1/I) uppercase code. */
export function generateCode(length = 8): string {
  let code = "";
  while (code.length < length) {
    for (const byte of randomBytes(length)) {
      // Rejection sampling: 256 % 32 === 0, so every byte maps evenly.
      code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
      if (code.length === length) break;
    }
  }
  return code;
}

export interface MessAccess {
  user: UserDocument;
  mess: HydratedDocument<IMess>;
  membership: HydratedDocument<IMessMembership>;
}

export async function requireMessAccess(
  messId: string,
  allowedRoles?: MessRole[],
  req?: Request,
): Promise<MessAccess> {
  if (!mongoose.Types.ObjectId.isValid(messId)) {
    throw new AppError(400, "INVALID_MESS_ID", "মেসের আইডি সঠিক নয়");
  }
  const user = await requireAuth(req);
  await connectDB();
  const [membership, mess] = await Promise.all([
    MessMembership.findOne({ messId, userId: user._id, status: "active" }).lean(),
    // Archived messes are inaccessible (same 403, no existence leak).
    Mess.findOne({ _id: messId, archivedAt: null }).lean(),
  ]);
  if (!membership || !mess) {
    // Never leak whether the mess exists.
    throw new AppError(403, "FORBIDDEN", "এই মেসে আপনার অ্যাক্সেস নেই");
  }
  if (allowedRoles?.length && !allowedRoles.includes(membership.role)) {
    throw new AppError(403, "INSUFFICIENT_ROLE", "এই কাজের অনুমতি আপনার নেই");
  }
  return {
    user,
    mess: mess as HydratedDocument<IMess>,
    membership: membership as HydratedDocument<IMessMembership>,
  };
}

export async function getOrCreateMonth(
  messId: string | mongoose.Types.ObjectId,
  monthKey: string,
  session?: ClientSession,
): Promise<HydratedDocument<IMonth>> {
  if (!MONTH_KEY_REGEX.test(monthKey)) {
    throw new AppError(400, "INVALID_MONTH_KEY", "মাসের ফরম্যাট সঠিক নয় (YYYY-MM)");
  }
  await connectDB();
  const existing = await Month.findOne({ messId, monthKey }).session(session ?? null);
  if (existing) return existing;
  const active = await MessMembership.find({ messId, status: "active" })
    .select("_id")
    .session(session ?? null);
  const month = await Month.findOneAndUpdate(
    { messId, monthKey },
    {
      $setOnInsert: {
        messId,
        monthKey,
        status: "open",
        memberIds: active.map((m) => m._id),
        openingBalances: [],
        version: 1,
      },
    },
    { upsert: true, new: true, ...(session ? { session } : {}) },
  );
  if (!month) throw new AppError(500, "MONTH_CREATE_FAILED", "মাস তৈরি করা যায়নি");
  return month;
}

export function assertMonthOpen(month: { status: string }): void {
  if (month.status === "locked") {
    throw new AppError(409, "MONTH_LOCKED", "এই মাসের হিসাব লক করা আছে");
  }
}
