import "server-only";

import { cookies } from "next/headers";
import { connectDB } from "./db";
import { AppError } from "./errors";
import { getAdminAuth } from "./firebase-admin";
import { User, type IUser } from "@/models/User";
import type { HydratedDocument } from "mongoose";

export const SESSION_COOKIE_NAME = "messmeal_session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

export type UserDocument = HydratedDocument<IUser>;

export type { PublicUser } from "./auth-types";
import type { PublicUser } from "./auth-types";
import { isSuperAdminEmail } from "./super-admin";
import { checkRevokedFor } from "./perf";

export function serializeUser(user: UserDocument): PublicUser {
  return {
    id: String(user._id),
    firebaseUid: user.firebaseUid,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar,
    lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : null,
    isSuperAdmin: isSuperAdminEmail(user.email),
  };
}

export { sanitizeRedirectPath } from "./redirect";

export async function createSessionFromIdToken(idToken: string): Promise<{
  sessionCookie: string;
  user: UserDocument;
}> {
  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(idToken, true);
  } catch {
    throw new AppError(401, "INVALID_TOKEN", "লগইন টোকেন সঠিক নয় বা মেয়াদ শেষ, আবার লগইন করুন");
  }
  await connectDB();
  const user = await User.findOneAndUpdate(
    { firebaseUid: decoded.uid },
    {
      $setOnInsert: {
        firebaseUid: decoded.uid,
        name: decoded.name,
        email: decoded.email,
        phone: decoded.phone_number,
        avatar: decoded.picture,
      },
      $set: { lastLoginAt: new Date() },
    },
    { upsert: true, new: true },
  );
  if (!user) throw new AppError(500, "USER_UPSERT_FAILED", "ব্যবহারকারী তৈরি করা যায়নি");
  let sessionCookie: string;
  try {
    sessionCookie = await getAdminAuth().createSessionCookie(idToken, {
      expiresIn: SESSION_MAX_AGE_SEC * 1000,
    });
  } catch {
    throw new AppError(401, "INVALID_TOKEN", "লগইন টোকেন সঠিক নয় বা মেয়াদ শেষ, আবার লগইন করুন");
  }
  return { sessionCookie, user };
}

async function loadUserByUid(uid: string): Promise<UserDocument | null> {
  await connectDB();
  // firebaseUid is unique-indexed; lean+select avoids full document hydration.
  const user = await User.findOne({ firebaseUid: uid })
    .select("_id firebaseUid name email phone avatar lastLoginAt")
    .lean();
  return user as UserDocument | null;
}

export async function getCurrentUser(req?: Request): Promise<UserDocument | null> {
  try {
    const authHeader = req?.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice("Bearer ".length).trim();
      if (token) {
        // Read-only: local signature/expiry only. Mutations: revocation check.
        const decoded = await getAdminAuth().verifyIdToken(token, checkRevokedFor(req));
        return loadUserByUid(decoded.uid);
      }
    }
    const cookieStore = await cookies();
    const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!session) return null;
    const decoded = await getAdminAuth().verifySessionCookie(session, checkRevokedFor(req));
    return loadUserByUid(decoded.uid);
  } catch {
    return null;
  }
}

export async function requireAuth(req?: Request): Promise<UserDocument> {
  const user = await getCurrentUser(req);
  if (!user) throw new AppError(401, "UNAUTHORIZED", "লগইন করা প্রয়োজন");
  return user;
}
