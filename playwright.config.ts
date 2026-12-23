import { defineConfig } from "@playwright/test";
import fs from "node:fs";

// Prefer an explicitly provided or locally installed Chrome so the audit
// runs without downloading Playwright browsers; CI can set PW_CHROME_PATH
// or fall back to Playwright's bundled Chromium.
const localChrome =
  "/home/hatch/workspace/tools/browsers/chrome/linux-159.0.8154.112/chrome-linux64/chrome";
const executablePath =
  process.env.PW_CHROME_PATH ??
  (fs.existsSync(localChrome) ? localChrome : undefined);

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PW_BASE_URL ?? "http://127.0.0.1:3100",
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: process.env.PW_BASE_URL
    ? undefined
    : {
        command: "npm run start -- -p 3100",
        url: "http://127.0.0.1:3100/api/health",
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
