import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminAuth: () => ({
    verifyIdToken: vi.fn(async () => { throw new Error("invalid"); }),
    verifySessionCookie: vi.fn(async () => { throw new Error("invalid"); }),
    createSessionCookie: vi.fn(async () => "cookie"),
    revokeRefreshTokens: vi.fn(async () => {}),
  }),
}));
vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => {}) }));
vi.mock("@/models/User", () => ({
  User: { findOne: vi.fn(async () => null), findOneAndUpdate: vi.fn(async () => null) },
}));

import { createSessionFromIdToken, requireAuth, sanitizeRedirectPath, serializeUser } from "@/lib/auth";
import { lastDayOfMonth } from "@/lib/date";
import { GET as authMe } from "@/app/api/auth/me/route";
import { AppError, handleApiError } from "@/lib/errors";
import { mapFirebaseAuthError } from "@/lib/firebase-errors";

describe("sanitizeRedirectPath", () => {
  it("blocks open redirects", () => {
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath(null)).toBe("/dashboard");
    expect(sanitizeRedirectPath(undefined)).toBe("/dashboard");
    expect(sanitizeRedirectPath("")).toBe("/dashboard");
  });
  it("allows same-site paths", () => {
    expect(sanitizeRedirectPath("/dashboard/meals?month=2026-12")).toBe(
      "/dashboard/meals?month=2026-12",
    );
    expect(sanitizeRedirectPath("/dashboard")).toBe("/dashboard");
  });
});

describe("mapFirebaseAuthError", () => {
  it("returns Bengali messages for known codes", () => {
    expect(mapFirebaseAuthError({ code: "auth/invalid-credential" })).toContain("ভুল");
    expect(mapFirebaseAuthError({ code: "auth/email-already-in-use" })).toContain("আগেই");
    expect(mapFirebaseAuthError({ code: "auth/weak-password" })).toContain("৬");
    expect(mapFirebaseAuthError({ code: "auth/too-many-requests" })).toContain("অনেকবার");
    expect(mapFirebaseAuthError({ code: "auth/popup-closed-by-user" })).toContain("বন্ধ");
    expect(mapFirebaseAuthError({ code: "auth/unauthorized-domain" })).toContain("অনুমোদিত নয়");
  });
  it("safe fallback for unknown", () => {
    expect(mapFirebaseAuthError({ code: "auth/whatever" })).toContain("আবার চেষ্টা");
    expect(mapFirebaseAuthError(new Error("x"))).toContain("আবার চেষ্টা");
    expect(mapFirebaseAuthError(null)).toContain("আবার চেষ্টা");
  });
});

describe("handleApiError", () => {
  it("formats AppError", async () => {
    const res = handleApiError(new AppError(401, "UNAUTHORIZED", "লগইন করা প্রয়োজন"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
    expect(JSON.stringify(body)).not.toContain("stack");
  });
  it("formats ZodError as 400", async () => {
    const parsed = z.object({ idToken: z.string().min(10) }).safeParse({ idToken: "x" });
    if (parsed.success) throw new Error("expected failure");
    const res = handleApiError(parsed.error);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
  });
  it("formats Mongo 11000 as 409", async () => {
    const res = handleApiError(Object.assign(new Error("dup"), { code: 11000 }));
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("DUPLICATE_KEY");
  });
  it("formats Mongoose ValidationError as 400 and unknown as 500", async () => {
    const validation = new Error("bad");
    validation.name = "ValidationError";
    expect(handleApiError(validation).status).toBe(400);
    const res = handleApiError(new Error("secret internals"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});

describe("requireAuth", () => {
  it("throws 401 when no session or bearer token", async () => {
    await expect(requireAuth()).rejects.toMatchObject({
      statusCode: 401,
      code: "UNAUTHORIZED",
    });
    await expect(
      requireAuth(new Request("http://localhost/api/auth/me")),
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe("hotfix: auth 401s, never 500", () => {
  it("invalid idToken -> 401 INVALID_TOKEN", async () => {
    await expect(createSessionFromIdToken("invalid_test_token")).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_TOKEN",
    });
  });
  it("GET /api/auth/me unauthenticated -> 401 JSON", async () => {
    const res = await authMe(new Request("http://localhost/api/auth/me"));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
  });
  it("handleApiError logs 500 server-side, leaks nothing", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = handleApiError(new Error("root cause detail"));
    expect(res.status).toBe(500);
    expect(spy).toHaveBeenCalled();
    expect(JSON.stringify(await res.json())).not.toContain("root cause");
    spy.mockRestore();
  });
});

describe("serializeUser isSuperAdmin", () => {
  it("flags only listed super admin emails", () => {
    process.env.SUPER_ADMIN_EMAILS = "admin@example.com";
    const base = { _id: "u1", firebaseUid: "f1", name: "A", lastLoginAt: null };
    expect(serializeUser({ ...base, email: "Admin@Example.com" } as never).isSuperAdmin).toBe(true);
    expect(serializeUser({ ...base, email: "user@example.com" } as never).isSuperAdmin).toBe(false);
    expect(serializeUser({ ...base, email: undefined } as never).isSuperAdmin).toBe(false);
    delete process.env.SUPER_ADMIN_EMAILS;
  });
});

describe("lastDayOfMonth", () => {
  it("handles 28/29/30/31-day months", () => {
    expect(lastDayOfMonth("2026-02")).toBe("2026-02-28");
    expect(lastDayOfMonth("2028-02")).toBe("2028-02-29");
    expect(lastDayOfMonth("2026-04")).toBe("2026-04-30");
    expect(lastDayOfMonth("2026-12")).toBe("2026-12-31");
  });
});
