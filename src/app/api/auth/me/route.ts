import { NextResponse } from "next/server";
import { getCurrentUser, serializeUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";

/**
 * Session probe: unauthenticated is a normal state on public pages, so
 * this returns 200 { user: null } instead of 401 (which browsers log as
 * a console error on every public page view).
 */
export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req);
    return NextResponse.json({ user: user ? serializeUser(user) : null });
  } catch (err) {
    return handleApiError(err);
  }
}
