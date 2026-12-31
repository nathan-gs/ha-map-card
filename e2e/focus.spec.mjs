import { test, expect, TILES } from "./fixtures.mjs";

const states = {
  "device_tracker.mower": { state: "home", attributes: { latitude: 51.05, longitude: 3.72, friendly_name: "Mower" } },
};

const baseConfig = {
  type: "custom:map-card",
  tile_layer_url: `${TILES}/base/{z}/{x}/{y}.png`,
  zoom: 16,
};

test("fits the entities while focus_entity has no position, and then goes there", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({
    ...baseConfig,
    focus_entity: "device_tracker.phone",
    entities: ["device_tracker.mower"],
  }, { ...states, "device_tracker.phone": { state: "unknown", attributes: {} } });

  const markers = page.locator("map-card map-card-entity-marker");
  await expect(markers).toHaveCount(1);
  // Every state change in Home Assistant gives the card a new hass.
  const updateHass = (attributes) => page.evaluate(async (attrs) => {
    const { hass } = window.card;
    const phone = { ...hass.states["device_tracker.phone"], attributes: attrs };
    window.card.hass = { ...hass, states: { ...hass.states, "device_tracker.phone": phone } };
    await window.card.updateComplete;
  }, attributes);

  await page.evaluate(() => { window.firstMap = window.card.map; });
  await updateHass({});
  expect(await page.evaluate(() => window.card.map === window.firstMap), "the map is kept").toBe(true);

  await updateHass({ latitude: 48.85, longitude: 2.35 });
  await expect.poll(() => page.evaluate(() => window.card.map.getCenter().lat)).toBeCloseTo(48.85, 2);
});

test("centers on focus_entity rather than on x and y", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({
    ...baseConfig,
    x: 48.85,
    y: 2.35,
    focus_entity: "device_tracker.mower",
    entities: ["device_tracker.mower"],
  }, states);

  await expect(page.locator("map-card map-card-entity-marker")).toHaveCount(1);
  expect(await page.evaluate(() => window.card.map.getCenter().lat)).toBeCloseTo(51.05, 2);
});
