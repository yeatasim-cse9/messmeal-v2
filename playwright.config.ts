import { defineConfig } from "@playwright/test";

// Use PW_CHROME_PATH for a custom local Chrome; otherwise Playwright
// uses its bundled Chromium (installed in CI).
const executablePath = process.env.PW_CHROME_PATH || undefined;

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
        // "/" not /api/health: health returns 503 without a DB (CI/local).
        url: "http://127.0.0.1:3100/",
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
