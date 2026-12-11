import { defineConfig, devices } from "@playwright/test";

// Chromium only for now (DECISIONS D-11). Set PW_CHROMIUM to a local Chromium if Playwright's own download is unavailable.
const executablePath = process.env.PW_CHROMIUM || undefined;
export const STUDIO_ROOT = "/tmp/tiaspi-e2e-studio";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:3100",
    // Chromium's fake microphone (a test beep) lets the studio and read-aloud be tested; it is never shipped
    launchOptions: { executablePath, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] },
    permissions: ["microphone"],
  },
  webServer: { command: `rm -rf ${STUDIO_ROOT} && PORT=3100 STUDIO_ROOT=${STUDIO_ROOT} node scripts/serve.mjs out --studio`, url: "http://localhost:3100", reuseExistingServer: true },
  projects: [
    { name: "phone", use: { ...devices["iPhone 13"], browserName: "chromium", defaultBrowserType: "chromium" } },
    { name: "laptop", use: { viewport: { width: 1440, height: 900 }, browserName: "chromium" } },
  ],
});
