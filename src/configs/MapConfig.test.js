import MapConfig from "./MapConfig.js";
import L from "leaflet";
import { describe, expect, it } from "@jest/globals";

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
});
