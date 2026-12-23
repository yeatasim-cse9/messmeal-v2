import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionFromIdToken,
  serializeUser,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
} from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { getAdminAuth } from "@/lib/firebase-admin";
import { rateLimitResponse } from "@/lib/rate-limit";

const bodySchema = z.object({ idToken: z.string().min(10) });

export async function POST(req: Request) {
  try {
    const limited = rateLimitResponse(req, "auth/session", 20);
    if (limited) return limited;
    const { idToken } = bodySchema.parse(await req.json());
    const { sessionCookie, user } = await createSessionFromIdToken(idToken);
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SEC,
    });
    return NextResponse.json({ user: serializeUser(user) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (session) {
      try {
        const decoded = await getAdminAuth().verifySessionCookie(session, true);
        await getAdminAuth().revokeRefreshTokens(decoded.uid);
      } catch {
        // Best effort: an invalid/expired session still gets cleared below.
      }
    }
    cookieStore.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
