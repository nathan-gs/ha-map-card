import L from "leaflet";
import SpreadMarkersRenderService, { spreadLayout } from "./SpreadMarkersRenderService";
import { describe, expect, it, jest } from '@jest/globals';

const shownAt = (item, offsets) => {
  const o = offsets.get(item.key) ?? { dx: 0, dy: 0 };
  return { x: item.x + o.dx, y: item.y + o.dy };
};

describe("spreadLayout", () => {
  it("leaves markers alone that don't overlap", () => {
    const offsets = spreadLayout([
      { key: "a", x: 0, y: 0, size: 48 },
      { key: "b", x: 100, y: 0, size: 48 },
    ]);
    expect(offsets.size).toBe(0);
  });

  it("spreads markers at one spot on a ring where none of them touch", () => {
    const items = ["a", "b", "c", "d", "e"].map((key) => ({ key, x: 10, y: 20, size: 48 }));
    const offsets = spreadLayout(items);
    expect(offsets.size).toBe(5);
    const points = items.map((i) => shownAt(i, offsets));
    for (let i = 0; i < points.length; i++) {
      // Around the shared spot, at least one marker away from it.
      expect(Math.hypot(points[i].x - 10, points[i].y - 20)).toBeGreaterThanOrEqual(48 - 1e-9);
      for (let j = i + 1; j < points.length; j++) {
        expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)).toBeGreaterThanOrEqual(48);
      }
    }
  });

  it("puts the first marker at the top and keeps configured order round the ring", () => {
    const items = ["a", "b", "c", "d"].map((key) => ({ key, x: 0, y: 0, size: 40 }));
    const offsets = spreadLayout(items);
    const a = shownAt(items[0], offsets);
    const b = shownAt(items[1], offsets);
    expect(a.x).toBeCloseTo(0);
    expect(a.y).toBeLessThan(0);
    expect(b.x).toBeGreaterThan(0);
  });

  it("groups transitively, so a chain of touching markers spreads as one", () => {
    const offsets = spreadLayout([
      { key: "a", x: 0, y: 0, size: 48 },
      { key: "b", x: 40, y: 0, size: 48 },
      { key: "c", x: 80, y: 0, size: 48 },
      { key: "far", x: 400, y: 0, size: 48 },
    ]);
    expect([...offsets.keys()].sort()).toEqual(["a", "b", "c"]);
  });

  it("keeps markers on the side of the group they really lie on", () => {
    const items = [
      { key: "right", x: 10, y: 0, size: 48 },
      { key: "left", x: -10, y: 0, size: 48 },
    ];
    const offsets = spreadLayout(items);
    expect(shownAt(items[0], offsets).x).toBeGreaterThan(shownAt(items[1], offsets).x);
  });
});

describe("SpreadMarkersRenderService", () => {
  const fakeMap = () => ({
    on: jest.fn(),
    off: jest.fn(),
    addLayer: jest.fn(),
    hasLayer: () => true,
    latLngToLayerPoint: (ll) => L.point(ll.lng * 1000, -ll.lat * 1000),
    layerPointToLatLng: (p) => L.latLng(-p.y / 1000, p.x / 1000),
  });
  const entity = (id, lat, lng, color = "red") => {
    const el = document.createElement("div");
    return { id, latLng: L.latLng(lat, lng), config: { size: 48, color }, marker: { getElement: () => el }, el };
  };

  it("moves overlapping markers, draws a leader and a dot for each, and puts them back", () => {
    const map = fakeMap();
    const entities = [entity("a", 1, 1), entity("b", 1, 1), entity("c", 5, 5)];
    let enabled = true;
    const service = new SpreadMarkersRenderService(map, () => entities, () => enabled);
    service.setup();
    expect(map.on).toHaveBeenCalledWith("zoomend viewreset", service._onZoomEnd);

    service.update();
    expect(entities[0].el.style.translate).not.toBe("");
    expect(entities[1].el.style.translate).not.toBe("");
    expect(entities[2].el.style.translate).toBe("");
    expect(service.leaderLayer.getLayers()).toHaveLength(4);

    enabled = false; // e.g. clustering switched on
    service.update();
    expect(entities[0].el.style.translate).toBe("");
    expect(service.leaderLayer.getLayers()).toHaveLength(0);

    enabled = true;
    service.update();
    service.cleanup();
    expect(entities[0].el.style.translate).toBe("");
    expect(map.off).toHaveBeenCalledWith("zoomend viewreset", service._onZoomEnd);
    expect(service.leaderLayer).toBeNull();
  });

  it("skips entities without a marker or position", () => {
    const map = fakeMap();
    const entities = [entity("a", 1, 1), { id: "b", latLng: null, marker: null, config: {} }];
    const service = new SpreadMarkersRenderService(map, () => entities, () => true);
    service.setup();
    service.update();
    expect(entities[0].el.style.translate).toBe("");
  });
});
