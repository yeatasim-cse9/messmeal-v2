import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (p: string) => readFileSync(p, "utf8");
describe("Task 31 flagship polish", () => {
  it("native motion + tap highlight + reduced motion", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("-webkit-tap-highlight-color: transparent");
    for (const k of ["slide-in-left", "slide-in-bottom", "backdrop-in"])
      expect(css).toContain(`@keyframes ${k}`);
    expect(css).toContain("cubic-bezier(0.16, 1, 0.3, 1)");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
  it("filter chips standardized h-9 rounded-xl", () => {
    for (const p of [
      "src/app/(dashboard)/dashboard/expenses/page.tsx",
      "src/app/(dashboard)/dashboard/deposits/page.tsx",
      "src/app/(dashboard)/dashboard/audit/page.tsx",
      "src/app/(dashboard)/admin/payments/page.tsx",
    ]) expect(read(p)).toContain("h-9");
  });
  it("members single toggle, login dvh card, admin Bn digits", () => {
    const m = read("src/app/(dashboard)/dashboard/members/page.tsx");
    expect(m).not.toContain("shadow-xs lg:hidden");
    expect(m).toContain("aria-expanded={formOpen}");
    const login = read("src/app/(public)/login/page.tsx");
    expect(login).toContain("min-h-dvh");
    expect(login).toContain("my-auto");
    expect(login).toContain("px-5 py-6");
    expect(read("src/app/(dashboard)/admin/payments/page.tsx")).toContain("value={toBnDigits(value)}");
  });
});
