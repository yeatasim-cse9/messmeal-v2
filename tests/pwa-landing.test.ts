import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const root = process.cwd();

describe("PWA manifest", () => {
  it("is standalone, Bengali, and starts at the dashboard", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/dashboard");
    expect(m.lang).toBe("bn");
    expect(m.name).toContain("Messmeal");
    expect(m.theme_color).toBe("#059669");
    expect(m.icons?.length).toBeGreaterThanOrEqual(2);
    expect(m.icons?.some((i) => i.sizes === "192x192")).toBe(true);
    expect(m.icons?.some((i) => i.sizes === "512x512")).toBe(true);
  });
});

describe("service worker", () => {
  const sw = readFileSync(join(root, "public/sw.js"), "utf8");

  it("precaches the offline fallback and icons", () => {
    expect(sw).toContain("/offline");
    expect(sw).toContain("/icons/icon-192.png");
    expect(sw).toContain("/icons/icon-512.png");
  });

  it("explicitly bypasses /api/ so financial JSON is never cached", () => {
    expect(sw).toMatch(/pathname\.startsWith\("\/api\/"\)/);
    // The API bypass must come before any cache handling.
    expect(sw.indexOf("/api/")).toBeLessThan(sw.indexOf("caches.match(request)"));
  });

  it("cache-first is limited to static assets and icons", () => {
    expect(sw).toContain("/_next/static/");
    expect(sw).toContain("/icons/");
    expect(sw).toContain("navigate");
  });
});

describe("PWA icons", () => {
  it.each(["icon-192.png", "icon-512.png", "apple-touch-icon.png"])(
    "%s exists and is a valid PNG",
    (name) => {
      const path = join(root, "public/icons", name);
      expect(existsSync(path)).toBe(true);
      const bytes = readFileSync(path);
      expect(bytes.length).toBeGreaterThan(100);
      // PNG magic bytes: 89 50 4E 47
      expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    },
  );
});
