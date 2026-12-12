/**
 * @jest-environment jsdom
 */
import { describe, expect, it, jest, beforeAll, beforeEach, afterEach } from "@jest/globals";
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
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
  }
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

const setupCardWithClustering = async () => {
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
  });
  card.hass = {
    states: {
      "person.alice": {
        entity_id: "person.alice",
        state: "home",
        attributes: { latitude: 51.05, longitude: 3.72, friendly_name: "Alice" },
      },
      "person.bob": {
        entity_id: "person.bob",
        state: "home",
        attributes: { latitude: 51.051, longitude: 3.721, friendly_name: "Bob" },
      },
    },
    themes: { darkMode: false },
    config: { latitude: 51.05, longitude: 3.72, time_zone: "UTC" },
  };

  document.body.appendChild(card);
  await card.updateComplete;
  return card;
};

describe("bundled leaflet.markercluster with L.noConflict (#275)", () => {
  it("clusters markers when window.L is undefined before load", async () => {
    expect(window.L).toBeUndefined();

    loadBundle();

    expect(window.L).toBeUndefined();

    const card = await setupCardWithClustering();
    expect(card.error).toBeUndefined();
    expect(card.entitiesRenderService.markerClusterGroup).toBeDefined();
    expect(card.entitiesRenderService.entities).toHaveLength(2);
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);

    // Also verify toggling clustering off and back on works with window.L undefined
    card.entitiesRenderService.toggleClustering();
    expect(card.entitiesRenderService.markerClusterGroup).toBeNull();
    card.entitiesRenderService.toggleClustering();
    expect(card.entitiesRenderService.markerClusterGroup).toBeDefined();
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
  });

  it("clusters markers and preserves pre-existing window.L without MarkerClusterGroup", async () => {
    const foreignLeaflet = { version: "1.9.4-other" };
    window.L = foreignLeaflet;

    loadBundle();

    // #161: pre-existing window.L must be restored and untouched
    expect(window.L).toBe(foreignLeaflet);
    expect(foreignLeaflet.MarkerClusterGroup).toBeUndefined();

    const card = await setupCardWithClustering();
    expect(card.error).toBeUndefined();
    expect(card.entitiesRenderService.markerClusterGroup).toBeDefined();
    expect(card.entitiesRenderService.entities).toHaveLength(2);
    expect(card.entitiesRenderService.markerClusterGroup.getLayers()).toHaveLength(2);
    expect(window.L).toBe(foreignLeaflet);
  });
});
