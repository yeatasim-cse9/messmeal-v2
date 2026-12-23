import { NextResponse, type NextRequest } from "next/server";

/**
 * Lightweight guard: cookie presence only. Full cryptographic
 * verification happens in the Node runtime via requireAuth().
 */
export function proxy(request: NextRequest) {
  const session = request.cookies.get("messmeal_session")?.value;
  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set(
      "next",
      request.nextUrl.pathname + request.nextUrl.search,
    );
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/onboarding", "/admin/:path*"],
};
