import { NextResponse } from "next/server";
import { getCurrentUser, serializeUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";

/** Current user, or 401 JSON when unauthenticated. */
export async function GET(req: Request) {
  try {
    const user = await getCurrentUser(req);
    if (!user) throw new AppError(401, "UNAUTHORIZED", "লগইন করা প্রয়োজন");
    return NextResponse.json({ user: serializeUser(user) });
  } catch (err) {
    return handleApiError(err);
  }
}
