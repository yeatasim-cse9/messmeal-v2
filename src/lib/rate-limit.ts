import { NextResponse } from "next/server";

/**
 * Lightweight in-memory sliding-window rate limiter keyed by IP + route.
 * Per-instance only (serverless instances each keep their own window) —
 * enough to blunt brute-force/abuse on sensitive endpoints at zero cost.
 */
const buckets = new Map<string, number[]>();

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Pure sliding-window check; returns true when the request is allowed. */
export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs = 60_000,
  now = Date.now(),
): boolean {
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  // Opportunistic cleanup so the map cannot grow unbounded.
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) {
      if (v.every((t) => t <= cutoff)) buckets.delete(k);
    }
  }
  return true;
}

/**
 * Returns a 429 Bengali response when `req` exceeds `limit` requests per
 * minute for `route`, or null when the request may proceed.
 */
export function rateLimitResponse(
  req: Request,
  route: string,
  limit: number,
): NextResponse | null {
  if (consumeRateLimit(`${route}:${clientIp(req)}`, limit)) return null;
  return NextResponse.json(
    {
      error: {
        code: "RATE_LIMITED",
        message: "অনেক বেশি চেষ্টা করা হয়েছে — অনুগ্রহ করে এক মিনিট পরে আবার চেষ্টা করুন",
      },
    },
    { status: 429, headers: { "Retry-After": "60" } },
  );
}
