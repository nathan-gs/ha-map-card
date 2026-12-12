import MapConfig from "./MapConfig.js";
import Logger from "../util/Logger.js";
import L from "leaflet";
import { describe, expect, it, jest } from "@jest/globals";

describe("MapConfig", () => {
  describe("constructor", () => {
    it("mapOptions", () => {
      const mapConfig = new MapConfig({
        x: 0.1,
        y: 0.1,
        map_options: { dragging: true },
      });

      expect(mapConfig.mapOptions.dragging).toBe(true);
    });

    it("allows disabling the default tile layer", () => {
      const mapConfig = new MapConfig({
        x: 0.1,
        y: 0.1,
        tile_layer_url: "",
      });

      expect(mapConfig.tileLayer).toBeNull();
    });

    it("normalizes simple CRS", () => {
      const mapConfig = new MapConfig({
        x: 0.1,
        y: 0.1,
        map_options: { crs: "simple", minZoom: -4 },
      });

      expect(mapConfig.mapOptions.crs).toBe(L.CRS.Simple);
      expect(mapConfig.mapOptions.minZoom).toBe(-4);
    });

    it("complains when neither a [X, Y], an entity or a focus entity is given", () => {
      expect(() =>  new MapConfig({})).toThrow("We need a map latitude & longitude; set at least [x, y], a focus_entity or have at least 1 entities defined.");
    });

  });
});

// auto-entities sends one entry per matching include rule, so an entity
// matching three rules arrived three times and drew three markers at one point.
describe("MapConfig.firstPerEntity", () => {
  it("keeps the first entry per entity and drops the rest", () => {
    const out = MapConfig.firstPerEntity([
      { entity: "device_tracker.t", color: "#299FD5", size: 30 },
      { entity: "device_tracker.s" },
      { entity: "device_tracker.t", size: 30 },
      { entity: "device_tracker.t", color: "red" },
    ]);
    expect(out).toEqual([
      { entity: "device_tracker.t", color: "#299FD5", size: 30 },
      { entity: "device_tracker.s" },
    ]);
  });

  it("treats a bare string and an object for the same entity as one", () => {
    expect(MapConfig.firstPerEntity(["device_tracker.t", { entity: "device_tracker.t", color: "red" }]))
      .toEqual(["device_tracker.t"]);
    expect(MapConfig.firstPerEntity([new String("device_tracker.t"), "device_tracker.t"])).toHaveLength(1);
  });

  it("keeps order and leaves a list without duplicates alone", () => {
    const list = [{ entity: "b" }, { entity: "a" }, "c"];
    expect(MapConfig.firstPerEntity(list)).toEqual(list);
    expect(MapConfig.firstPerEntity([])).toEqual([]);
  });

  it("passes entries with no entity id through, however many", () => {
    const odd = [{ color: "red" }, { color: "red" }, { entity: "" }, { entity: "" }, null];
    expect(MapConfig.firstPerEntity(odd)).toEqual(odd);
  });

  it("is what the constructor uses", () => {
    const cfg = new MapConfig({
      x: 0.1, y: 0.1,
      entities: [{ entity: "device_tracker.t", color: "#299FD5" }, { entity: "device_tracker.t" }, "device_tracker.s"],
    });
    expect(cfg.entities.map((e) => e.id)).toEqual(["device_tracker.t", "device_tracker.s"]);
    expect(cfg.entities[0].color).toBe("#299FD5");
  });

  it("does not change the input array", () => {
    const list = [{ entity: "a" }, { entity: "a" }];
    MapConfig.firstPerEntity(list);
    expect(list).toHaveLength(2);
  });
});

describe("MapConfig tile layer zoom defaults (#155)", () => {
  it("defaults OSM tileLayer to maxZoom 20 and maxNativeZoom 19", () => {
    const cfg = new MapConfig({ x: 0.1, y: 0.1 });
    expect(cfg.tileLayer.options.maxZoom).toBe(20);
    expect(cfg.tileLayer.options.maxNativeZoom).toBe(19);
  });

  it("propagates map_options.maxZoom to tileLayer and tile_layers", () => {
    const cfg = new MapConfig({
      x: 0.1, y: 0.1,
      map_options: { maxZoom: 25 },
      tile_layers: [{ url: "https://example.com/{z}/{x}/{y}.png" }],
    });
    expect(cfg.tileLayer.options.maxZoom).toBe(25);
    expect(cfg.tileLayer.options.maxNativeZoom).toBe(19);
    expect(cfg.tileLayers[0].options.maxZoom).toBe(25);
  });

  it("respects explicit tile_layer_options and does not force maxNativeZoom on custom URLs", () => {
    const cfg = new MapConfig({
      x: 0.1, y: 0.1,
      tile_layer_url: "https://custom.tiles/{z}/{x}/{y}.png",
      tile_layer_options: { maxZoom: 22 },
      tile_layers: [{ url: "https://example.com/{z}/{x}/{y}.png", options: { maxZoom: 17 } }],
    });
    expect(cfg.tileLayer.options.maxZoom).toBe(22);
    expect(cfg.tileLayer.options.maxNativeZoom).toBeUndefined();
    expect(cfg.tileLayers[0].options.maxZoom).toBe(17);
  });
});

describe("MapConfig card_size: auto (#72)", () => {
  it("detects auto size and defaults to numeric size otherwise", () => {
    const autoCfg = new MapConfig({ x: 0.1, y: 0.1, card_size: "auto" });
    expect(autoCfg.isAutoSize).toBe(true);
    expect(autoCfg.mapHeight).toBe(0);

    const numCfg = new MapConfig({ x: 0.1, y: 0.1 });
    expect(numCfg.isAutoSize).toBe(false);
    expect(numCfg.mapHeight).toBe(270);
  });

  it("subtracts header height from mapHeight when title is configured", () => {
    const titledCfg = new MapConfig({ x: 0.1, y: 0.1, title: "My Map", card_size: 5 });
    expect(titledCfg.hasTitle).toBe(true);
    expect(titledCfg.mapHeight).toBe(192);
  });
});

describe("MapConfig clustering, layers, theme, and history options", () => {
  it("supports cluster_markers defaults, booleans, and 'auto'", () => {
    expect(new MapConfig({ x: 0.1, y: 0.1 }).clusterMarkers).toBe(false);
    expect(new MapConfig({ x: 0.1, y: 0.1, cluster_markers: true }).clusterMarkers).toBe(true);
    expect(new MapConfig({ x: 0.1, y: 0.1, cluster_markers: "auto" }).clusterMarkers).toBe("auto");
  });

  it("normalizes theme_mode and falls back to auto on invalid values", () => {
    expect(new MapConfig({ x: 0.1, y: 0.1, theme_mode: "dark" }).themeMode).toBe("dark");
    expect(new MapConfig({ x: 0.1, y: 0.1, theme_mode: "light" }).themeMode).toBe("light");
    expect(new MapConfig({ x: 0.1, y: 0.1, theme_mode: "invalid" }).themeMode).toBe("auto");
  });

  it("clears top-level historyStart/historyEnd when history_date_selection is enabled", () => {
    const cfg = new MapConfig({
      x: 0.1,
      y: 0.1,
      history_date_selection: true,
      history_start: "2 hours ago",
      history_end: "now",
    });
    expect(cfg.historyDateSelection).toBe(true);
    expect(cfg.historyStart).toBeNull();
    expect(cfg.historyEnd).toBeNull();
  });

  it("normalizes single-object wms, geojson, tile_layers, and plugins into arrays", () => {
    const cfg = new MapConfig({
      x: 0.1,
      y: 0.1,
      layer_control: true,
      wms: { url: "https://wms.example.com", name: "Radar" },
      geojson: { entity: "sensor.route" },
      tile_layers: { url: "https://tiles.example.com/{z}/{x}/{y}.png", name: "Sat" },
      plugins: { name: "custom", url: "/local/plugin.js", options: { key: "val" } },
      entities: [{ entity: "person.a", history_show_line: true }],
    });

    expect(cfg.layerControl).toBe(true);
    expect(cfg.wms).toHaveLength(1);
    expect(cfg.geojson).toHaveLength(1);
    expect(cfg.tileLayers).toHaveLength(1);
    expect(cfg.plugins).toHaveLength(1);
    expect(cfg.plugins[0].name).toBe("custom");
    expect(cfg.plugins[0].options).toEqual({ key: "val" });
    expect(cfg.entitiesWithShowPath).toEqual([]);
  });

  it("enables debug logging when debug: true is set", () => {
    const debugSpy = jest.spyOn(console, "debug").mockImplementation(() => {});
    try {
      new MapConfig({ x: 0.1, y: 0.1, debug: true });
      expect(Logger.isDebugEnabled()).toBe(true);
    } finally {
      Logger._debugEnabled = false;
      debugSpy.mockRestore();
    }
  });

  it("throws from _setConfigWithDefault when both input and default are null", () => {
    const cfg = new MapConfig({ x: 0.1, y: 0.1 });
    expect(() => cfg._setConfigWithDefault(undefined, null)).toThrow("Missing key ");
  });
});
