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
      // Where the browser Playwright downloads does not run (NixOS), point
      // CHROMIUM_PATH at an installed Chromium or Chrome instead.
      executablePath: process.env.CHROMIUM_PATH || undefined,
    },
  },
});
