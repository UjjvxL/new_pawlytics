import { defineConfig, devices } from "@playwright/test";

const liveBaseUrl = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: true,
  // One retry on CI so a single flaky live-data check (Google Places, Maps) cannot block
  // a deploy; local runs keep zero retries so flakiness stays visible.
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: liveBaseUrl || "http://127.0.0.1:4173",
    channel: "chrome",
    geolocation: { latitude: 45.5019, longitude: -73.5674 },
    permissions: ["geolocation"],
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Tests must never spend money: Google Places is blocked at the network level
    // unless a run explicitly opts in with LIVE_GOOGLE_APIS=1.
    launchOptions: process.env.LIVE_GOOGLE_APIS
      ? undefined
      : { args: ["--host-resolver-rules=MAP places.googleapis.com ~NOTFOUND"] },
  },
  projects: [
    {
      name: "desktop-chrome",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "android-chrome",
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "ios-sized-chrome",
      use: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      },
    },
  ],
  webServer: liveBaseUrl
    ? undefined
    : {
        command: "npm run dev -- --host 127.0.0.1 --port 4173",
        url: "http://127.0.0.1:4173",
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
