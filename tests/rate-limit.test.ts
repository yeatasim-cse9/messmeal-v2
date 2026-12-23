import { describe, expect, it } from "vitest";
import { clientIp, consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

describe("rate limiter", () => {
  it("allows up to the limit then blocks within the window", () => {
    const key = `test:${Math.random()}`;
    const now = 1_000_000;
    expect(consumeRateLimit(key, 3, 60_000, now)).toBe(true);
    expect(consumeRateLimit(key, 3, 60_000, now + 1)).toBe(true);
    expect(consumeRateLimit(key, 3, 60_000, now + 2)).toBe(true);
    expect(consumeRateLimit(key, 3, 60_000, now + 3)).toBe(false);
    // After the window slides past, requests are allowed again.
    expect(consumeRateLimit(key, 3, 60_000, now + 61_000)).toBe(true);
  });

  it("extracts client IP from proxy headers", () => {
    const req = new Request("http://x/", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(clientIp(req)).toBe("1.2.3.4");
    expect(clientIp(new Request("http://x/"))).toBe("unknown");
  });

  it("returns a 429 Bengali response when exceeded", async () => {
    const route = `r-${Math.random()}`;
    const mk = () =>
      new Request("http://x/", { headers: { "x-real-ip": "9.9.9.9" } });
    expect(rateLimitResponse(mk(), route, 1)).toBeNull();
    const blocked = rateLimitResponse(mk(), route, 1);
    expect(blocked?.status).toBe(429);
    const body = await blocked!.json();
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(body.error.message).toContain("এক মিনিট");
  });
});
