import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const bundle = join(root, "dist/map-card.js");

const HOME_ASSISTANT = "http://homeassistant.test";

/** Tile servers for the tests. Any path gets the same empty tile. */
export const TILES = "https://tiles.test";

const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };

// What the fake Home Assistant serves.
const files = {
  "/": join(root, "e2e/harness.html"),
  "/fake-home-assistant.js": join(root, "e2e/fake-home-assistant.js"),
  "/map-card.js": bundle,
};
// The card asks for Leaflet's stylesheet here, and that stylesheet for its
// images. Home Assistant's frontend provides both.
const LEAFLET = /^\/static\/images\/leaflet\/((?:images\/)?[\w.-]+)$/;
const leafletDist = join(root, "node_modules/leaflet/dist");

/**
 * @param {string} pathname
 * @returns {string|undefined} the file behind a path of the fake Home Assistant
 */
function fileFor(pathname) {
  const leaflet = pathname.match(LEAFLET);
  const file = leaflet ? join(leafletDist, leaflet[1]) : files[pathname];
  return file && existsSync(file) ? file : undefined;
}

const EMPTY_TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

export const test = base.extend({
  // A page that is a dashboard of a fake Home Assistant, with the built card
  // loaded. Every request is answered here, so nothing leaves the machine, and
  // the test fails when the page logs an error.
  homeAssistant: async ({ page }, use) => {
    if (!existsSync(bundle)) {
      throw new Error("dist/map-card.js is missing: run `npm run build` first.");
    }

    const problems = [];
    const tileRequests = [];
    page.on("pageerror", (error) => problems.push(`uncaught: ${error.stack ?? error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") {
        problems.push(`console.error: ${message.text()}`);
      }
    });

    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === HOME_ASSISTANT) {
        const file = fileFor(url.pathname);
        if (!file) {
          problems.push(`the fake Home Assistant has no ${url.pathname}`);
          return route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" });
        }
        return route.fulfill({ path: file, contentType: contentTypes[extname(file)] });
      }
      if (url.origin === TILES) {
        tileRequests.push(url.pathname);
        return route.fulfill({ body: EMPTY_TILE, contentType: "image/png" });
      }
      return route.abort();
    });

    await page.goto(`${HOME_ASSISTANT}/`);

    await use({
      // Paths of the tiles asked for so far.
      tileRequests,
      // Puts a card on the page: its YAML as an object, and the states of the
      // entities, as entity id -> { state, attributes }.
      mountCard: (config, states) =>
        page.evaluate(([c, s]) => window.fakeHomeAssistant.mountCard(c, s), [config, states]),
      // Changes the state of entities: entity id -> new state.
      setStates: (changes) => page.evaluate((c) => window.fakeHomeAssistant.setStates(c), changes),
      // The messages the card subscribed to, as a promise.
      subscriptions: () => page.evaluate(() => window.fakeHomeAssistant.subscriptions),
    });

    expect(problems, "errors logged by the page").toEqual([]);
  },
});

export { expect };
