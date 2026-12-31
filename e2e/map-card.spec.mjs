import { test, expect, TILES } from "./fixtures.mjs";

const HOME = { latitude: 51.0543, longitude: 3.7174 };

const at = (north, east, attributes = {}) => ({
  latitude: HOME.latitude + north,
  longitude: HOME.longitude + east,
  ...attributes,
});

const states = {
  "device_tracker.mower": { state: "home", attributes: at(0, 0, { friendly_name: "Mower" }) },
  "device_tracker.car": { state: "home", attributes: at(0.002, 0.001, { friendly_name: "Car" }) },
  "device_tracker.bike": { state: "home", attributes: at(-0.002, 0.001, { friendly_name: "Bike" }) },
  "person.anna": {
    state: "home",
    attributes: at(0.001, 0.002, { friendly_name: "Anna", device_trackers: ["device_tracker.anna_phone"] }),
  },
  "person.ben": {
    state: "home",
    attributes: at(-0.001, 0.002, { friendly_name: "Ben", device_trackers: ["device_tracker.ben_phone"] }),
  },
  // A zone lists the trackers that are inside it.
  "zone.home": {
    state: "1",
    attributes: at(0, -0.001, { friendly_name: "Home", radius: 50, device_trackers: ["device_tracker.mower"] }),
  },
  "device_tracker.anna_phone": { state: "home", attributes: at(0.001, 0.002, { friendly_name: "Anna's phone" }) },
  "device_tracker.ben_phone": { state: "home", attributes: at(-0.001, 0.002, { friendly_name: "Ben's phone" }) },
};

const baseConfig = {
  type: "custom:map-card",
  // The default base map is Home Assistant's vector map, which needs its style
  // files and WebGL. A raster base map needs neither.
  tile_layer_url: `${TILES}/base/{z}/{x}/{y}.png`,
  zoom: 16,
};

// The history trails and GeoJSON shapes the card drew, by line colour.
const shapes = (page, color) => page.locator(`map-card .leaflet-overlay-pane path[stroke="${color}"]`);
const strokeWidth = async (page, color) => Number(await shapes(page, color).getAttribute("stroke-width"));

test("loads as a custom card and draws a map with a marker for each entity", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({ ...baseConfig, entities: ["device_tracker.mower", "person.anna"] }, states);

  await expect(page.locator("map-card .leaflet-container")).toBeVisible();
  await expect(page.locator("map-card .leaflet-control-zoom")).toBeVisible();
  await expect(page.locator("map-card map-card-entity-marker")).toHaveCount(2);
  await expect.poll(() => homeAssistant.tileRequests.some((path) => path.startsWith("/base/"))).toBe(true);
  // The card reports a failed render in a banner on the map.
  await expect(page.locator("map-card .leaflet-control", { hasText: "Error found" })).toHaveCount(0);

  const pickerEntry = await page.evaluate(() => window.customCards.find((card) => card.type === "map-card"));
  expect(pickerEntry).toMatchObject({ name: "Map Card", preview: true });
  expect(pickerEntry.documentationURL).toMatch(/^https:\/\//);
});

test("shows a new icon of an entity on its marker", async ({ page, homeAssistant }) => {
  const { "device_tracker.mower": mower } = states;
  await homeAssistant.mountCard({
    ...baseConfig,
    entities: [{ entity: "device_tracker.mower", display: "icon" }],
  }, { "device_tracker.mower": { ...mower, attributes: { ...mower.attributes, icon: "mdi:battery-50" } } });

  const icon = page.locator("map-card map-card-entity-marker ha-icon");
  await expect(icon).toHaveAttribute("icon", "mdi:battery-50");
  await page.evaluate(() => {
    const { hass } = window.card;
    const entity = hass.states["device_tracker.mower"];
    const changed = { ...entity, attributes: { ...entity.attributes, icon: "mdi:battery-40" } };
    window.card.hass = { ...hass, states: { ...hass.states, "device_tracker.mower": changed } };
  });
  await expect(icon).toHaveAttribute("icon", "mdi:battery-40");
});

test("stacks the map buttons under the zoom control and they work", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({
    ...baseConfig,
    cluster_markers: true,
    focus_follow: "contains",
    focus_history_toggle: true,
    tile_layers: [{ url: `${TILES}/satellite/{z}/{x}/{y}.png`, name: "Satellite", visible: false, button: true }],
    entities: ["device_tracker.mower", "person.anna"],
  }, states);

  const buttons = page.locator('map-card ha-icon-button[part="button"]');
  await expect(buttons).toHaveCount(5);
  expect(await buttons.evaluateAll((all) => all.map((button) => button.getAttribute("label")))).toEqual([
    "Reset focus",
    "Toggle grouping",
    "Focus on entities only",
    "Pause auto-fit",
    "Show Satellite",
  ]);

  const zoomControl = await page.locator("map-card .leaflet-control-zoom").boundingBox();
  const tops = await buttons.evaluateAll((all) => all.map((button) => button.getBoundingClientRect().top));
  expect(tops[0]).toBeGreaterThanOrEqual(zoomControl.y + zoomControl.height);
  for (let index = 1; index < tops.length; index++) {
    expect(tops[index], `button ${index + 1} sits below button ${index}`).toBeGreaterThan(tops[index - 1]);
  }

  const layerButton = page.locator("map-card ha-icon-button.layer-button");
  await expect(layerButton).toHaveAttribute("aria-pressed", "false");
  expect(homeAssistant.tileRequests.filter((path) => path.startsWith("/satellite/"))).toEqual([]);
  await layerButton.click();
  await expect(layerButton).toHaveAttribute("aria-pressed", "true");
  await expect(layerButton).toHaveAttribute("label", "Hide Satellite");
  await expect.poll(() => homeAssistant.tileRequests.some((path) => path.startsWith("/satellite/"))).toBe(true);
  await layerButton.click();
  await expect(layerButton).toHaveAttribute("aria-pressed", "false");

  const focusToggle = page.locator("map-card ha-icon-button.focus-history-toggle");
  await focusToggle.click();
  await expect(focusToggle).toHaveAttribute("label", "Focus on entities and history");
});

test("shows names as text, and pictures whatever their file name", async ({ page, homeAssistant }) => {
  const name = '<img src="x" onerror="window.injected = true"> <b>Bold</b> & co';
  await homeAssistant.mountCard({
    ...baseConfig,
    entities: [{ entity: "geo_location.event", history_start: "1 hour ago", history_line_color: "red" }],
  }, {
    "geo_location.event": {
      state: "1",
      attributes: at(0, 0, { friendly_name: name, entity_picture: `${TILES}/pictures/my photo (1).png` }),
    },
  });

  const tooltip = page.locator("map-card .leaflet-tooltip");
  await page.locator("map-card map-card-entity-marker").hover();
  await expect(tooltip).toHaveText(name);
  // The dots on its trail show the name as well, with the time.
  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);
  await shapes(page, "red").nth(1).dispatchEvent("mouseover");
  await expect(tooltip).toContainText(name);
  expect(await page.evaluate(() => window.injected)).toBeUndefined();

  await expect.poll(() => homeAssistant.tileRequests).toContain("/pictures/my%20photo%20(1).png");
});

test("draws history with history_line_width in pixels or in meters", async ({ page, homeAssistant }) => {
  const history = { history_start: "2 hours ago", history_show_dots: false };
  await homeAssistant.mountCard({
    ...baseConfig,
    entities: [
      { entity: "device_tracker.mower", ...history, history_line_color: "red", history_line_width: "8 m" },
      { entity: "device_tracker.car", ...history, history_line_color: "blue", history_line_width: 5 },
      { entity: "device_tracker.bike", ...history, history_line_color: "green" },
    ],
  }, states);

  await expect(shapes(page, "blue")).toHaveAttribute("stroke-width", "5");
  await expect(shapes(page, "green")).toHaveAttribute("stroke-width", "3");

  // A width in meters follows the scale of the map: Web Mercator shows
  // 156543.03392 * cos(latitude) / 2^zoom meters per pixel.
  const expectedPixels = () => page.evaluate(() => {
    const map = window.card.map;
    return 8 / (156543.03392 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** map.getZoom());
  });
  await expect.poll(() => strokeWidth(page, "red")).toBeCloseTo(await expectedPixels(), 1);
  const before = await strokeWidth(page, "red");
  expect(before).toBeGreaterThan(1);

  await page.evaluate(() => window.card.map.setZoom(window.card.map.getZoom() + 1));
  await expect.poll(() => strokeWidth(page, "red")).toBeCloseTo(before * 2, 1);
  await expect(shapes(page, "blue")).toHaveAttribute("stroke-width", "5");
});

test("loads the history of an entity that is shown later, until it is hidden", async ({ page, homeAssistant }) => {
  const history = { history_start: "input_number.hours" };
  await homeAssistant.mountCard({
    ...baseConfig,
    entities: [
      { entity: "device_tracker.mower", ...history },
      { entity: "device_tracker.car", ...history, conditions: [{ condition: "state", entity: "input_boolean.car", state: "on" }] },
    ],
  }, {
    ...states,
    "input_number.hours": { state: "2", attributes: {} },
    "input_boolean.car": { state: "off", attributes: {} },
  });
  const markers = page.locator("map-card map-card-entity-marker");
  const requests = async (entityId) => (await homeAssistant.subscriptions())
    .filter((message) => message.type === "history/stream" && message.entity_ids.includes(entityId)).length;

  await expect.poll(() => requests("device_tracker.mower")).toBe(1);
  expect(await requests("device_tracker.car")).toBe(0);

  await homeAssistant.setStates({ "input_boolean.car": "on" });
  await expect(markers).toHaveCount(2);
  await expect.poll(() => requests("device_tracker.car")).toBe(1);

  await homeAssistant.setStates({ "input_boolean.car": "off" });
  await expect(markers).toHaveCount(1);
  await homeAssistant.setStates({ "input_number.hours": "5" });
  await expect.poll(() => requests("device_tracker.mower")).toBe(2);
  expect(await requests("device_tracker.car")).toBe(1);
});

test("styles GeoJSON features by their simplestyle properties", async ({ page, homeAssistant }) => {
  const square = (west, south) => ({
    type: "Polygon",
    coordinates: [[[west, south], [west + 0.002, south], [west + 0.002, south + 0.001], [west, south + 0.001], [west, south]]],
  });
  const field = {
    state: "ok",
    attributes: at(-0.002, 0, {
      friendly_name: "Field",
      zone_data: {
        type: "FeatureCollection",
        features: [
          { type: "Feature", properties: { stroke: "#ff0000", "stroke-width": 6, "fill-opacity": 0.1 }, geometry: square(3.714, 51.052) },
          { type: "Feature", properties: { name: "plain" }, geometry: square(3.718, 51.052) },
          { type: "Feature", properties: { "marker-icon": "mdi:navigation", "marker-rotation": 90 }, geometry: { type: "Point", coordinates: [3.716, 51.054] } },
          { type: "Feature", properties: { "marker-color": "#00aa00" }, geometry: { type: "Point", coordinates: [3.717, 51.054] } },
        ],
      },
    }),
  };
  await homeAssistant.mountCard({
    ...baseConfig,
    entities: [{ entity: "sensor.field", geojson: { attribute: "zone_data", color: "#3388ff", weight: 2, hide_marker: true } }],
  }, { ...states, "sensor.field": field });

  // A feature's own style wins over the card's options ...
  await expect(shapes(page, "#ff0000")).toHaveAttribute("stroke-width", "6");
  await expect(shapes(page, "#ff0000")).toHaveAttribute("fill-opacity", "0.1");
  // ... which a feature without style keeps.
  await expect(shapes(page, "#3388ff")).toHaveAttribute("stroke-width", "2");
  await expect(shapes(page, "#00aa00")).toHaveCount(1);

  const icon = page.locator('map-card .leaflet-marker-pane ha-icon[icon="mdi:navigation"]');
  await expect(icon).toHaveAttribute("style", /rotate\(90deg\)/);
});

test("asks for the history of a zone, and of a person with use_base_entity_only, without their trackers", async ({ homeAssistant }) => {
  const history = { history_start: "1 hour ago" };
  await homeAssistant.mountCard({
    ...baseConfig,
    entities: [
      { entity: "person.anna", ...history, use_base_entity_only: true },
      { entity: "person.ben", ...history },
      { entity: "zone.home", ...history },
    ],
  }, states);

  const requested = async () => (await homeAssistant.subscriptions())
    .filter((message) => message.type === "history/stream")
    .map((message) => message.entity_ids);
  await expect.poll(requested).toHaveLength(3);
  expect(await requested()).toEqual(expect.arrayContaining([
    ["person.anna"],
    ["device_tracker.ben_phone", "person.ben"],
    ["zone.home"],
  ]));
});

test("colors the history of wildcard entities with the card's gradient", async ({ page, homeAssistant }) => {
  await homeAssistant.mountCard({
    ...baseConfig,
    history_start: "2 hours ago",
    history_color_gradient: ["#ff0000", "#ff0000"],
    entities: ["device_tracker.mow*"],
  }, states);

  const lines = page.locator("map-card .leaflet-overlay-pane path[stroke]");
  await expect(lines.first()).toBeAttached();
  const colors = await lines.evaluateAll((all) => all.map((line) => line.getAttribute("stroke")));
  expect([...new Set(colors)]).toEqual(["#ff0000"]);
});
