import { test, expect, TILES } from "./fixtures.mjs";

const states = {
  "device_tracker.mower": { state: "home", attributes: { latitude: 51.05, longitude: 3.72, friendly_name: "Mower" } },
};

const baseConfig = {
  type: "custom:map-card",
  tile_layer_url: `${TILES}/base/{z}/{x}/{y}.png`,
  zoom: 16,
};

test("loads the tiles of a URL with a template that Home Assistant renders", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({
    ...baseConfig,
    tile_layers: [{ url: `${TILES}/radar/{% if is_state('sun.sun', 'below_horizon') %}night{% endif %}/{z}/{x}/{y}.png` }],
    entities: ["device_tracker.mower"],
  }, states);

  // The result comes in while the first tiles are still loading.
  await expect(page.locator('map-card img[src*="/radar/rendered/"]').first()).toBeAttached();
  await expect(page.locator('map-card img[src*="is_state"]')).toHaveCount(0);
});
