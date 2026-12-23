import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "small-android-360", width: 360, height: 800 },
  { name: "iphone-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 },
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
        if (msg.type() === "error") consoleErrors.push(msg.text());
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

      expect(pageErrors, `uncaught page errors on ${path}`).toEqual([]);
      expect(consoleErrors, `console errors on ${path}`).toEqual([]);
    });
  }
}
