import { test, expect, TILES } from "./fixtures.mjs";

const states = {
  "device_tracker.mower": { state: "home", attributes: { latitude: 51.05, longitude: 3.72, friendly_name: "Mower" } },
};

const baseConfig = {
  type: "custom:map-card",
  tile_layer_url: `${TILES}/base/{z}/{x}/{y}.png`,
  zoom: 16,
};

test("shows a layer with history for the card's history_start, with a button to hide it", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({
    ...baseConfig,
    history_start: "2026-01-02T03:00:00.000Z",
    tile_layers: [
      { url: `${TILES}/radar/{time}/{z}/{x}/{y}.png`, history: "time", name: "Radar", button: true },
      { url: `${TILES}/clouds/{time}/{z}/{x}/{y}.png`, history: "time", name: "Clouds", visible: false },
    ],
    entities: ["device_tracker.mower"],
  }, states);

  const requested = (prefix) => homeAssistant.tileRequests.filter((path) => decodeURIComponent(path).startsWith(prefix));
  await expect.poll(() => requested("/radar/2026-01-02T03:00:00.000Z/").length).toBeGreaterThan(0);
  expect(requested("/clouds/")).toEqual([]);

  const radar = page.locator('.leaflet-tile-pane img[src*="/radar/"]');
  await expect(radar.first()).toBeAttached();
  await page.locator('map-card ha-icon-button[label="Hide Radar"]').click();
  await expect(radar).toHaveCount(0);
});
