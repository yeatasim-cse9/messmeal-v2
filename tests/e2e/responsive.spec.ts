import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "small-android-360", width: 360, height: 800 },
  { name: "mobile-375", width: 375, height: 812 },
  { name: "iphone-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "large-desktop-1920", width: 1920, height: 1080 },
] as const;

const PAGES = ["/", "/login", "/join", "/privacy", "/terms", "/offline"] as const;

for (const vp of VIEWPORTS) {
  for (const path of PAGES) {
    test(`${vp.name} ${path}: no overflow, no errors, touch targets`, async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() !== "error") return;
        // Expected: AppProviders probes /api/auth/me on public pages and
        // the unauthenticated session check correctly returns 401 (the
        // browser logs it as a resource error). Anything else fails.
        if (/Failed to load resource:.*401/.test(msg.text())) return;
        consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(String(err)));

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(path, { waitUntil: "networkidle" });

      // Zero horizontal overflow.
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `horizontal overflow on ${path} @${vp.width}px`,
      ).toBeLessThanOrEqual(overflow.innerWidth);

      // Primary interactive elements (header nav, buttons, main CTAs)
      // must be touch-friendly: >= 40px tall when visible.
      const smallTargets = await page.evaluate(() => {
        const els = document.querySelectorAll(
          'header a, header button, main button, main a[href="/login"], main a[href="/join"], main a[href="/dashboard"]',
        );
        const bad: string[] = [];
        els.forEach((el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (
            r.width > 0 &&
            r.height > 0 &&
            style.visibility !== "hidden" &&
            style.display !== "none" &&
            r.height < 40
          ) {
            bad.push(
              `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" h=${Math.round(r.height)}`,
            );
          }
        });
        return bad;
      });
      expect(smallTargets, `touch targets <40px on ${path}`).toEqual([]);

      // Header controls (hamburger/mess/month/avatar) must never clip
      // past the viewport edge — regression guard for 360/375px.
      const clippedHeader = await page.evaluate(() => {
        const bad: string[] = [];
        document.querySelectorAll("header a, header button").forEach((el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (r.width === 0 || style.display === "none" || style.visibility === "hidden") return;
          if (r.right > window.innerWidth + 0.5 || r.left < -0.5) {
            bad.push(
              `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" left=${Math.round(r.left)} right=${Math.round(r.right)} inner=${window.innerWidth}`,
            );
          }
        });
        return bad;
      });
      expect(clippedHeader, `header clipped on ${path} @${vp.width}px`).toEqual([]);

      expect(pageErrors, `uncaught page errors on ${path}`).toEqual([]);
      expect(consoleErrors, `console errors on ${path}`).toEqual([]);
    });
  }
}
