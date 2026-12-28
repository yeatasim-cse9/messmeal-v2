import { describe, expect, it } from "vitest";
import {
  QUERY_DEFAULTS, checkRevokedFor, isReadOnlyRequest,
  prefetchTargetFor, receiptPayloadSaving,
} from "@/lib/perf";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

describe("task38 auth revocation policy", () => {
  it("read-only requests skip revocation round-trip", () => {
    expect(isReadOnlyRequest(undefined)).toBe(true);
    expect(isReadOnlyRequest({ method: "GET" })).toBe(true);
    expect(isReadOnlyRequest({ method: "HEAD" })).toBe(true);
    expect(checkRevokedFor({ method: "GET" })).toBe(false);
  });
  it("mutations keep revocation check", () => {
    for (const m of ["POST", "PATCH", "PUT", "DELETE"]) {
      expect(checkRevokedFor({ method: m })).toBe(true);
    }
  });
  it("auth.ts wires checkRevokedFor into session + id token verify", () => {
    const src = read("src/lib/auth.ts");
    expect(src).toContain("verifySessionCookie(session, checkRevokedFor(req))");
    expect(src).toContain("verifyIdToken(token, checkRevokedFor(req))");
    expect(src).toContain('.select("_id firebaseUid name email phone avatar lastLoginAt")');
    expect(read("src/models/User.ts")).toContain("unique: true");
  });
});

describe("task38 query cache + prefetch", () => {
  it("warm-cache defaults", () => {
    expect(QUERY_DEFAULTS).toMatchObject({
      staleTime: 60_000, gcTime: 600_000,
      refetchOnWindowFocus: false, refetchOnReconnect: true, retry: 1,
    });
  });
  it("prefetch keys match page query keys", () => {
    expect(prefetchTargetFor("/dashboard/expenses", "m1", "2026-12"))
      .toEqual({ queryKey: ["expenses", "m1", "2026-12"], url: "/api/messes/m1/months/2026-12/expenses" });
    expect(prefetchTargetFor("/dashboard", "m1", "2026-12")?.queryKey)
      .toEqual(["summary", "m1", "2026-12"]);
    expect(prefetchTargetFor("/dashboard/members", "m1", "2026-12")?.queryKey)
      .toEqual(["members", "m1"]);
    expect(prefetchTargetFor("/dashboard/settings", "m1", "2026-12")).toBeNull();
  });
  it("mess id persisted + auth/mess stale 5m", () => {
    expect(read("src/components/providers/MessProvider.tsx")).toContain("ACTIVE_MESS_STORAGE_KEY");
    expect(read("src/components/providers/MessProvider.tsx")).toContain("5 * 60_000");
    expect(read("src/components/providers/AppProviders.tsx")).toContain("5 * 60_000");
  });
});

describe("task38 receipt lazy-load", () => {
  it("list payload shrinks >90% with receipts", () => {
    const blob = "data:image/webp;base64," + "A".repeat(150_000);
    const rows = Array.from({ length: 10 }, (_, i) => ({
      id: String(i), desc: "বাজার", amountPaisa: 50000, receiptImage: blob,
    }));
    const { beforeBytes, afterBytes, savedPct } = receiptPayloadSaving(rows);
    expect(afterBytes).toBeLessThan(beforeBytes / 10);
    expect(savedPct).toBeGreaterThan(90);
  });
  it("list APIs project receipt out, single GET serves it tenant-scoped", () => {
    for (const p of [
      "src/app/api/messes/[messId]/months/[monthKey]/expenses/route.ts",
      "src/app/api/messes/[messId]/months/[monthKey]/bills/route.ts",
    ]) {
      const src = read(p);
      expect(src).toContain("$project: { receiptImage: 0 }");
      expect(src).toContain("hasReceipt");
      expect(src).toContain("includeReceipt: false");
    }
    for (const p of [
      "src/app/api/messes/[messId]/months/[monthKey]/expenses/[expenseId]/route.ts",
      "src/app/api/messes/[messId]/months/[monthKey]/bills/[billId]/route.ts",
    ]) {
      const src = read(p);
      expect(src).toContain("export async function GET");
      expect(src).toContain("requireMessAccess(messId, undefined, req)");
      expect(src).toContain("private, no-store");
    }
  });
  it("UI chips lazy-fetch; edit form omits untouched receipt", () => {
    expect(read("src/app/(dashboard)/dashboard/expenses/page.tsx")).toContain("?receipt=1");
    expect(read("src/app/(dashboard)/dashboard/bills/page.tsx")).toContain("?receipt=1");
    expect(read("src/components/transparency/ReceiptPicker.tsx")).toContain("fetchReceiptImage");
  });
  it("mobile header has no backdrop blur; drawer will-change", () => {
    const shell = read("src/components/layout/DashboardShell.tsx");
    expect(shell).toContain("bg-card/95");
    expect(shell).toContain("md:backdrop-blur-md");
    expect(shell).not.toContain("backdrop-blur-lg");
    expect(shell).toContain("will-change-transform");
    expect(shell).toContain("onPointerDown");
  });
});
