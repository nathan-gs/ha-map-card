import { defineConfig } from "@playwright/test";

// Browser tests: the built card (dist/map-card.js) in Chromium, on a page that
// stands in for Home Assistant. Run `npm run build` first, then `npm run test:e2e`.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    browserName: "chromium",
    viewport: { width: 1000, height: 700 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      // CHROMIUM_PATH runs the tests in an installed Chromium or Chrome instead
      // of the browser Playwright downloads. NixOS needs that, as the download
      // does not start there, and CI uses it to skip the download.
      executablePath: process.env.CHROMIUM_PATH || undefined,
    },
  },
});
