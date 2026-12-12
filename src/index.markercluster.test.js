/**
 * @jest-environment jsdom
 */
import { describe, expect, it, jest, beforeAll, beforeEach, afterEach } from "@jest/globals";
import { TextDecoder, TextEncoder } from "util";
import { rollup } from "rollup";
import rollupConfig from "../rollup.config.js";

// Regression test for #275:
// src/index.js calls L.noConflict() to avoid clobbering Home Assistant's
// window.L (#161). Because leaflet.markercluster@1.5.3 references global `L`
// at runtime (e.g. `return new L.MarkerClusterGroup(options)`), restoring
// window.L to undefined or another Leaflet instance caused cluster_markers to
// throw on setup/toggle. The Rollup bundle must bind `L` inside
// leaflet.markercluster to our bundled Leaflet instance.

let bundleCode;

beforeAll(async () => {
  const bundle = await rollup(rollupConfig);
  try {
    const { output } = await bundle.generate(rollupConfig.output);
    bundleCode = output[0].code;
  } finally {
    await bundle.close();
  }
}, 30000);

beforeEach(() => {
  delete window.L;
  delete window.customCards;
  if (typeof globalThis.TextDecoder === "undefined") {
    globalThis.TextDecoder = TextDecoder;
  }
  if (typeof globalThis.TextEncoder === "undefined") {
    globalThis.TextEncoder = TextEncoder;
  }
  if (typeof window.URL.createObjectURL !== "function") {
    window.URL.createObjectURL = jest.fn(() => "blob:mock");
  }
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
  }
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  jest.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  document.body.innerHTML = "";
  jest.restoreAllMocks();
});

const loadBundle = () => {
  const exports = {};
  const module = { exports };
  const fn = new Function("exports", "module", bundleCode);
  fn(exports, module);
  return module.exports;
};

const makeHass = (aliceCoords = [51.05, 3.72], bobCoords = [51.051, 3.721]) => ({
  states: {
    "person.alice": {
      entity_id: "person.alice",
      state: "home",
      attributes: { latitude: aliceCoords[0], longitude: aliceCoords[1], friendly_name: "Alice" },
    },
    "person.bob": {
      entity_id: "person.bob",
      state: "home",
      attributes: { latitude: bobCoords[0], longitude: bobCoords[1], friendly_name: "Bob" },
    },
  },
  themes: { darkMode: false },
  config: { latitude: 51.05, longitude: 3.72, time_zone: "UTC" },
});

const setupCard = async (configOverrides = {}, hass = makeHass()) => {
  const MapCard = customElements.get("map-card");
  expect(MapCard).toBeDefined();

  const card = document.createElement("map-card");
  card.setConfig({
    cluster_markers: true,
    zoom: 14,
    entities: [
      { entity: "person.alice" },
      { entity: "person.bob" },
    ],
    ...configOverrides,
  });
  card.hass = hass;

  document.body.appendChild(card);
  await card.updateComplete;
  return card;
};

describe("bundled leaflet.markercluster with L.noConflict (#275)", () => {
  it("clusters markers, handles live updates, reconfigure, and toggle when window.L is undefined", async () => {
    expect(window.L).toBeUndefined();

    loadBundle();

    expect(window.L).toBeUndefined();

    const card = await setupCard({ cluster_markers: true });
    expect(card.error).toBeUndefined();
    expect(card.entitiesRenderService.markerClusterGroup).toBeDefined();
    expect(card.entitiesRenderService.entities).toHaveLength(2);
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);

    // Live entity position update while clustered
    const movedHass = makeHass([51.06, 3.73], [51.051, 3.721]);
    await card.entitiesRenderService.render(movedHass);
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
    expect(card.entitiesRenderService.entities[0].marker.getLatLng().lat).toBeCloseTo(51.06);

    // Toggling clustering off and back on with window.L undefined
    card.entitiesRenderService.toggleClustering();
    expect(card.entitiesRenderService.markerClusterGroup).toBeNull();
    card.entitiesRenderService.toggleClustering();
    expect(card.entitiesRenderService.markerClusterGroup).toBeDefined();
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);

    // Reconfiguring entities (removing one) while clustered
    const nextEntities = card._config.entities.slice(0, 1);
    card.entitiesRenderService.reconfigure(nextEntities, movedHass, new Set(["person.bob"]));
    expect(card.entitiesRenderService.entities).toHaveLength(1);
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(1);
    expect(window.L).toBeUndefined();
  });

  it("clusters markers with cluster_markers: 'auto' and preserves pre-existing window.L without MarkerClusterGroup", async () => {
    const foreignLeaflet = { version: "1.9.4-other" };
    window.L = foreignLeaflet;

    loadBundle();

    // #161: pre-existing window.L must be restored and untouched
    expect(window.L).toBe(foreignLeaflet);
    expect(foreignLeaflet.MarkerClusterGroup).toBeUndefined();

    const card = await setupCard({ cluster_markers: "auto" });
    expect(card.error).toBeUndefined();
    expect(card.entitiesRenderService.markerClusterGroup).toBeDefined();
    expect(card.entitiesRenderService.entities).toHaveLength(2);
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
    expect(window.L).toBe(foreignLeaflet);
  });

  it("does not clobber or call Home Assistant's own window.L.markerClusterGroup (#161 + #275)", async () => {
    const haMarkerClusterGroup = jest.fn(() => {
      throw new Error("Should not call HA's window.L.markerClusterGroup");
    });
    const haLeaflet = {
      version: "1.9.4-ha",
      markerClusterGroup: haMarkerClusterGroup,
    };
    window.L = haLeaflet;

    loadBundle();

    expect(window.L).toBe(haLeaflet);
    expect(window.L.markerClusterGroup).toBe(haMarkerClusterGroup);

    const card = await setupCard({ cluster_markers: true });
    expect(card.error).toBeUndefined();
    expect(haMarkerClusterGroup).not.toHaveBeenCalled();
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
  });

  it("does not create a markerClusterGroup when cluster_markers is false", async () => {
    loadBundle();

    const card = await setupCard({ cluster_markers: false });
    expect(card.error).toBeUndefined();
    expect(card.entitiesRenderService.markerClusterGroup).toBeUndefined();
    expect(card.entitiesRenderService.entities).toHaveLength(2);
  });

  it("supports multiple clustered map-card instances on the same page", async () => {
    loadBundle();

    const card1 = await setupCard({ cluster_markers: true });
    const card2 = await setupCard({ cluster_markers: "auto" });

    expect(card1.error).toBeUndefined();
    expect(card2.error).toBeUndefined();
    expect(card1.entitiesRenderService.markerClusterGroup).not.toBe(
      card2.entitiesRenderService.markerClusterGroup
    );
    expect(card1.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
    expect(card2.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
  });
});
