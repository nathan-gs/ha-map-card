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

    it("passes dark_mode_filter through to tile_layers and wms", () => {
      const mapConfig = new MapConfig({
        x: 0.1,
        y: 0.1,
        tile_layers: [{ url: "https://sat.example/{z}/{y}/{x}", dark_mode_filter: false }, { url: "https://plain.example/{z}/{x}/{y}.png" }],
        wms: [{ url: "https://wms.example/wms", dark_mode_filter: false }],
      });

      expect(mapConfig.tileLayers.map((l) => l.darkModeFilter)).toEqual([false, true]);
      expect(mapConfig.wms[0].darkModeFilter).toBe(false);
      expect(mapConfig.tileLayers[0].options.className).toBe("map-card-no-dark-filter");
    });

    it("spread_markers is off by default and on when set", () => {
      expect(new MapConfig({ x: 0.1, y: 0.1 }).spreadMarkers).toBe(false);
      expect(new MapConfig({ x: 0.1, y: 0.1, spread_markers: true }).spreadMarkers).toBe(true);
    });

    it("focus_history_toggle is off by default and on when set", () => {
      expect(new MapConfig({ x: 0.1, y: 0.1 }).focusHistoryToggle).toBe(false);
      expect(new MapConfig({ x: 0.1, y: 0.1, focus_history_toggle: true }).focusHistoryToggle).toBe(true);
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

  it("aligns effectiveMaxZoom with tile_layer_options.maxZoom and respects lower explicit map_options.maxZoom", () => {
    const viaTileOpts = new MapConfig({
      x: 0.1, y: 0.1,
      tile_layer_options: { maxZoom: 22 },
      tile_layers: [{ url: "https://example.com/{z}/{x}/{y}.png" }],
    });
    expect(viaTileOpts.effectiveMaxZoom).toBe(22);
    expect(viaTileOpts.tileLayer.options.maxZoom).toBe(22);
    expect(viaTileOpts.tileLayers[0].options.maxZoom).toBe(22);

    const capped = new MapConfig({
      x: 0.1, y: 0.1,
      map_options: { maxZoom: 16 },
    });
    expect(capped.effectiveMaxZoom).toBe(16);
    expect(capped.tileLayer.options.maxZoom).toBe(16);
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

  it("passes history_start on to the layers, for the ones that follow it", () => {
    const cfg = new MapConfig({
      entities: ["device_tracker.phone"],
      history_start: "2 hours ago",
      wms: { url: "https://wms.test", history: "time" },
      tile_layers: [{ url: "https://tiles.test/{time}/{z}/{x}/{y}.png", history: "time" }],
    });
    expect(cfg.wms[0].historyStart).toBe("2 hours ago");
    expect(cfg.tileLayers[0].historyStart).toBe("2 hours ago");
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

describe("MapConfig vector_style (#203)", () => {
  it("defaults to Home Assistant native vector styles while keeping OSM tileLayer as fallback", () => {
    const cfg = new MapConfig({ x: 0.1, y: 0.1 });
    expect(cfg.vectorStyle).not.toBeNull();
    expect(cfg.vectorStyle.light).toBe("/static/map/light.json");
    expect(cfg.vectorStyle.dark).toBe("/static/map/dark.json");
    expect(cfg.tileLayer).not.toBeNull();
    expect(cfg.tileLayer.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(cfg.hasExplicitTileLayerAttribution).toBe(false);
  });

  it("disables vectorStyle when tile_layer_url is explicitly configured (or empty)", () => {
    const customRaster = new MapConfig({
      x: 0.1, y: 0.1,
      tile_layer_url: "https://custom.tiles/{z}/{x}/{y}.png",
    });
    expect(customRaster.vectorStyle).toBeNull();
    expect(customRaster.tileLayer.url).toBe("https://custom.tiles/{z}/{x}/{y}.png");

    const disabledBase = new MapConfig({
      x: 0.1, y: 0.1,
      tile_layer_url: "",
    });
    expect(disabledBase.vectorStyle).toBeNull();
    expect(disabledBase.tileLayer).toBeNull();
  });

  it("disables default vectorStyle for simple CRS maps", () => {
    const cfg = new MapConfig({
      x: 0, y: 0,
      map_options: { crs: "simple" },
    });
    expect(cfg.vectorStyle).toBeNull();
  });

  it("allows opting out of vectorStyle with false or empty string to use default OSM raster", () => {
    const optOutFalse = new MapConfig({ x: 0.1, y: 0.1, vector_style: false });
    expect(optOutFalse.vectorStyle).toBeNull();
    expect(optOutFalse.tileLayer.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");

    const optOutEmpty = new MapConfig({ x: 0.1, y: 0.1, vector_style: "" });
    expect(optOutEmpty.vectorStyle).toBeNull();
    expect(optOutEmpty.tileLayer.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
  });

  it("supports custom vector_style URL, light/dark object, and optional raster fallback", () => {
    const single = new MapConfig({
      x: 0.1, y: 0.1,
      vector_style: "https://styles.mydomain.xyz/light.json",
      tile_layer_attribution: "&copy; My Server",
    });
    expect(single.vectorStyle.light).toBe("https://styles.mydomain.xyz/light.json");
    expect(single.vectorStyle.dark).toBe("https://styles.mydomain.xyz/light.json");
    expect(single.hasExplicitTileLayerAttribution).toBe(true);

    const themed = new MapConfig({
      x: 0.1, y: 0.1,
      vector_style: {
        light: "https://styles.mydomain.xyz/light.json",
        dark: "https://styles.mydomain.xyz/dark.json",
      },
      tile_layer_url: "",
      wms: [{ url: "https://wms.example.com", options: { layers: "rain" }, name: "Rain" }],
      tile_layers: [{ url: "https://overlay.example.com/{z}/{x}/{y}.png", name: "Radar" }],
      geojson: [{ url: "/local/zone.geojson" }],
      layer_control: true,
    });
    expect(themed.vectorStyle.light).toBe("https://styles.mydomain.xyz/light.json");
    expect(themed.vectorStyle.dark).toBe("https://styles.mydomain.xyz/dark.json");
    expect(themed.tileLayer).toBeNull();
    expect(themed.wms).toHaveLength(1);
    expect(themed.tileLayers).toHaveLength(1);
    expect(themed.geojson).toHaveLength(1);
    expect(themed.layerControl).toBe(true);
  });

  it("parses vector_layers as array or single object", () => {
    const arrCfg = new MapConfig({
      x: 0.1, y: 0.1,
      vector_layers: [
        { style: "https://styles.example.com/transit.json", name: "Transit", options: { opacity: 0.7 } },
        { url: "ha", name: "Native", visible: false },
      ],
    });
    expect(arrCfg.vectorLayers).toHaveLength(2);
    expect(arrCfg.vectorLayers[0].name).toBe("Transit");
    expect(arrCfg.vectorLayers[0].options.opacity).toBe(0.7);
    expect(arrCfg.vectorLayers[1].visible).toBe(false);

    const singleCfg = new MapConfig({
      x: 0.1, y: 0.1,
      vector_layers: { style: "https://styles.example.com/transit.json", name: "Transit" },
    });
    expect(singleCfg.vectorLayers).toHaveLength(1);
    expect(singleCfg.vectorLayers[0].style.light).toBe("https://styles.example.com/transit.json");
  });

  it("parses scale_ruler boolean and object options", () => {
    expect(new MapConfig({ x: 0.1, y: 0.1 }).scaleRuler).toBeNull();
    expect(new MapConfig({ x: 0.1, y: 0.1, scale_ruler: false }).scaleRuler).toBeNull();
    expect(new MapConfig({ x: 0.1, y: 0.1, scale_ruler: true }).scaleRuler).toEqual({
      metric: null,
      imperial: null,
      maxWidth: 100,
      position: "bottomleft",
    });
    expect(new MapConfig({
      x: 0.1,
      y: 0.1,
      scale_ruler: { metric: true, imperial: true, max_width: 160, position: "bottomright" },
    }).scaleRuler).toEqual({
      metric: true,
      imperial: true,
      maxWidth: 160,
      position: "bottomright",
    });
    expect(new MapConfig({
      x: 0.1,
      y: 0.1,
      scale_ruler: { position: "invalid", max_width: -5 },
    }).scaleRuler).toEqual({
      metric: null,
      imperial: null,
      maxWidth: 100,
      position: "bottomleft",
    });
  });

  it("parses aspect_ratio strings, percentages, numbers, and rejects invalid values", () => {
    expect(MapConfig.parseAspectRatio("16:9")).toEqual({ w: 16, h: 9 });
    expect(MapConfig.parseAspectRatio("4/3")).toEqual({ w: 4, h: 3 });
    expect(MapConfig.parseAspectRatio("3x2")).toEqual({ w: 3, h: 2 });
    expect(MapConfig.parseAspectRatio("50%")).toEqual({ w: 100, h: 50 });
    expect(MapConfig.parseAspectRatio(1.5)).toEqual({ w: 1.5, h: 1 });
    expect(MapConfig.parseAspectRatio("2")).toEqual({ w: 2, h: 1 });
    expect(MapConfig.parseAspectRatio("")).toBeNull();
    expect(MapConfig.parseAspectRatio("0:9")).toBeNull();
    expect(MapConfig.parseAspectRatio("-50%")).toBeNull();
    expect(MapConfig.parseAspectRatio("bad")).toBeNull();

    const cfg = new MapConfig({ x: 0.1, y: 0.1, aspect_ratio: "16:9" });
    expect(cfg.aspectRatioCss).toBe("16 / 9");
    expect(cfg.hasExplicitCardSize).toBe(false);

    const sized = new MapConfig({ x: 0.1, y: 0.1, card_size: 7 });
    expect(sized.hasExplicitCardSize).toBe(true);
    expect(sized.aspectRatioCss).toBeNull();
  });

  it("parses map_style preset strings and custom objects", () => {
    expect(new MapConfig({ x: 0.1, y: 0.1 }).mapStyle).toBeNull();
    const neonCfg = new MapConfig({ x: 0.1, y: 0.1, map_style: "neon" });
    expect(neonCfg.mapStyle.base).toBe("neon");
    expect(neonCfg.mapStyle.isDarkStyle(false)).toBe(true);

    const customCfg = new MapConfig({
      x: 0.1,
      y: 0.1,
      map_style: { base: "gray", colors: { water: "#0055aa" }, layers: { building: false } },
    });
    expect(customCfg.mapStyle.base).toBe("gray");
    expect(customCfg.mapStyle.colors.water).toBe("#0055aa");
    expect(customCfg.mapStyle.layers.building).toBe(false);
  });

  it("parses geo_location_sources as array or single entry and allows omitting x/y/entities (#70)", () => {
    const arrCfg = new MapConfig({
      geo_location_sources: [
        "blitzortung",
        { source: "usgs_earthquakes_feed", display: "icon", color: "orange", size: 28 },
      ],
    });
    expect(arrCfg.geoLocationSources).toHaveLength(2);
    expect(arrCfg.geoLocationSources[0].source).toBe("blitzortung");
    expect(arrCfg.geoLocationSources[1].source).toBe("usgs_earthquakes_feed");
    expect(arrCfg.geoLocationSources[1].options.color).toBe("orange");

    const singleCfg = new MapConfig({
      geo_location_sources: "all",
    });
    expect(singleCfg.geoLocationSources).toHaveLength(1);
    expect(singleCfg.geoLocationSources[0].isAll).toBe(true);
  });

  it("parses wildcard entities and filter.include / filter.exclude without requiring x/y (#183)", () => {
    const filterOnly = new MapConfig({
      filter: {
        include: ["person.*"],
        exclude: ["person.no_track"],
      },
    });
    expect(filterOnly.entities).toEqual([]);
    expect(filterOnly.entityFilter.hasRules).toBe(true);
    expect(filterOnly.entityFilter.matchRuleIndex("person.alice")).toBe(0);
    expect(filterOnly.entityFilter.matchRuleIndex("person.no_track")).toBe(-1);

    const mixed = new MapConfig({
      entities: [
        "zone.home",
        { entity: "sensor.hft_*_status", display: "icon", color: "green" },
        "person.alice",
      ],
      filter: {
        include: ["person.*"],
        exclude: ["person.no_track"],
      },
    });
    expect(mixed.entities.map((e) => e.id)).toEqual(["zone.home", "person.alice"]);
    expect(mixed.entityFilter.include).toHaveLength(2);
    expect(mixed.entityFilter.include[0].pattern).toBe("sensor.hft_*_status");
    expect(mixed.entityFilter.include[1].pattern).toBe("person.*");
  });

  it("parses card-level conditions array or single object", () => {
    expect(new MapConfig({ x: 0.1, y: 0.1 }).conditions).toEqual([]);
    const cfg = new MapConfig({
      x: 0.1,
      y: 0.1,
      conditions: [{ condition: "state", state_not: "home" }],
    });
    expect(cfg.conditions).toEqual([{ condition: "state", state_not: "home" }]);

    const single = new MapConfig({
      x: 0.1,
      y: 0.1,
      conditions: { condition: "state", state_not: "home" },
    });
    expect(single.conditions).toEqual([{ condition: "state", state_not: "home" }]);
  });
});
