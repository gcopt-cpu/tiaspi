import { defineConfig, devices } from "@playwright/test";
// Records a walkthrough video of the app in reviewer preview (npx playwright test -c tests/demo/playwright.demo.config.ts)
export default defineConfig({
  testDir: ".",
  timeout: 300_000,
  outputDir: "/tmp/tiaspi-demo-results",
  use: {
    baseURL: "http://localhost:3100",
    ...devices["iPhone 13"],
    browserName: "chromium",
    defaultBrowserType: "chromium",
    video: { mode: "on", size: { width: 390, height: 664 } },
    launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined, slowMo: 120 },
  },
  webServer: { command: "PORT=3100 node scripts/serve.mjs out", cwd: "../..", url: "http://localhost:3100", reuseExistingServer: true },
});
