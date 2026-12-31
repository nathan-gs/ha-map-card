import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import VectorStyleConfig from "../configs/VectorStyleConfig.js";
import MapStyleConfig from "../configs/MapStyleConfig.js";
import TileLayerConfig from "../configs/TileLayerConfig.js";
import {
  CONTEXT_RESTORE_GRACE,
  MAX_WEBGL_CONTEXTS,
  acquireWebGLOverlaySlot,
  createBaseLayer,
  loadStyle,
  releaseWebGLOverlaySlot,
  resetWebGL2SupportCache,
  resolveWorkerRequest,
  supportsWebGL2,
  whenMapReady,
} from "./BaseLayer.js";
import { resetMapTilesTokenCache } from "../services/HaMapTilesTokenService.js";

jest.mock("../util/Logger.js");

const SAMPLE_LIGHT_STYLE = {
  version: 8,
  sources: { openstreetmap: { type: "vector", url: "https://vector.openstreetmap.org/shortbread_v1/tilejson.json" } },
  layers: [],
  glyphs: "/static/map/fonts/{fontstack}/{range}.pbf",
  sprite: [{ id: "basics", url: "/static/map/sprites/basics/sprites" }],
};

const SAMPLE_DARK_STYLE = {
  version: 8,
  sources: { openstreetmap: { type: "vector", url: "https://vector.openstreetmap.org/shortbread_v1/tilejson.json" } },
  layers: [{ id: "background", type: "background" }],
  glyphs: "/static/map/fonts/{fontstack}/{range}.pbf",
  sprite: "/static/map/sprites/basics/sprites",
};

const clone = (obj) => JSON.parse(JSON.stringify(obj));

const mockWebGL2 = (supported) => {
  resetWebGL2SupportCache();
  const loseContext = jest.fn();
  const spy = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((type) => {
    if (type !== "webgl2") return null;
    if (!supported) return null;
    return {
      getExtension: jest.fn(() => ({ loseContext })),
    };
  });
  return { spy, loseContext };
};

const createMockMap = ({ readyImmediately = true } = {}) => {
  const listeners = new Map();
  let readyCallback = null;
  const tilePane = document.createElement("div");

  const map = {
    addLayer: jest.fn(),
    on: jest.fn((event, cb) => {
      const list = listeners.get(event) ?? [];
      list.push(cb);
      listeners.set(event, list);
    }),
    getPane: jest.fn((name) => (name === "tilePane" ? tilePane : null)),
    whenReady: jest.fn((cb) => {
      if (readyImmediately) {
        cb();
      } else {
        readyCallback = cb;
      }
    }),
    _emit: (event) => {
      (listeners.get(event) ?? []).forEach((cb) => cb());
    },
    _triggerReady: () => {
      if (readyCallback) {
        const cb = readyCallback;
        readyCallback = null;
        cb();
      }
    },
    _tilePane: tilePane,
  };
  return map;
};

const createMockGlLayer = () => {
  const glListeners = new Map();
  const container = document.createElement("div");
  container.className = "leaflet-gl-layer";

  const glMap = {
    on: jest.fn((event, cb) => {
      const list = glListeners.get(event) ?? [];
      list.push(cb);
      glListeners.set(event, list);
    }),
    setStyle: jest.fn(),
    _emit: (event) => {
      (glListeners.get(event) ?? []).forEach((cb) => cb());
    },
  };

  const layer = {
    addTo: jest.fn((map) => {
      map.getPane?.("tilePane")?.appendChild(container);
      return layer;
    }),
    remove: jest.fn(() => {
      container.remove();
    }),
    getContainer: jest.fn(() => container),
    getMaplibreMap: jest.fn(() => glMap),
    _glMap: glMap,
    _container: container,
  };

  return layer;
};

const createMockUrlResolver = () => {
  const registered = [];
  return {
    resolveUrl: jest.fn((url) => url),
    registerLayer: jest.fn((layer, template) => {
      registered.push({ layer, template });
    }),
    _registered: registered,
  };
};

describe("BaseLayer", () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    resetWebGL2SupportCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetMapTilesTokenCache();
    jest.restoreAllMocks();
    jest.useRealTimers();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });

  describe("supportsWebGL2", () => {
    it("caches positive probe without calling WEBGL_lose_context", () => {
      const { spy, loseContext } = mockWebGL2(true);

      expect(supportsWebGL2()).toBe(true);
      expect(supportsWebGL2()).toBe(true);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(loseContext).not.toHaveBeenCalled();
    });

    it("returns true immediately when WebGL2RenderingContext is defined without probing canvas", () => {
      const { spy } = mockWebGL2(false);
      const orig = globalThis.WebGL2RenderingContext;
      globalThis.WebGL2RenderingContext = function WebGL2RenderingContext() {};
      try {
        expect(supportsWebGL2()).toBe(true);
        expect(spy).not.toHaveBeenCalled();
      } finally {
        if (orig === undefined) {
          delete globalThis.WebGL2RenderingContext;
        } else {
          globalThis.WebGL2RenderingContext = orig;
        }
      }
    });

    it("returns false when WebGL2 context is unavailable", () => {
      mockWebGL2(false);
      expect(supportsWebGL2()).toBe(false);
    });
  });

  describe("resolveWorkerRequest", () => {
    it("resolves root-relative tile and asset URLs against location.href for blob workers", () => {
      expect(resolveWorkerRequest("/api/map_tiles/vector/11/1045/684.mvt")).toEqual({
        url: `${location.origin}/api/map_tiles/vector/11/1045/684.mvt`,
      });
      expect(resolveWorkerRequest("https://tiles.example.com/11/1045/684.mvt")).toEqual({
        url: "https://tiles.example.com/11/1045/684.mvt",
      });
    });
  });

  describe("loadStyle", () => {
    it("resolves origin-relative sprite arrays against the style URL and leaves glyphs untouched", async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });

      const style = await loadStyle("/static/map/light.json");

      expect(globalThis.fetch).toHaveBeenCalledWith("/static/map/light.json");
      expect(style.sprite).toEqual([
        { id: "basics", url: `${location.origin}/static/map/sprites/basics/sprites` },
      ]);
      expect(style.glyphs).toBe("/static/map/fonts/{fontstack}/{range}.pbf");
    });

    it("resolves relative string sprites against a cross-origin style URL", async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          version: 8,
          sources: {},
          layers: [],
          sprite: "/v1/sprites/light",
        }),
      });

      const style = await loadStyle("https://styles.mydomain.xyz/light.json");

      expect(style.sprite).toBe("https://styles.mydomain.xyz/v1/sprites/light");
    });

    it("resolves entity templates in style URLs via urlResolver", async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ version: 8, sources: {}, layers: [] }),
      });
      const urlResolver = {
        resolveUrl: jest.fn(() => "https://styles.mydomain.xyz/20260421/light.json"),
      };

      await loadStyle("https://styles.mydomain.xyz/{{ states('sensor.map_ver') }}/light.json", urlResolver);

      expect(urlResolver.resolveUrl).toHaveBeenCalledWith(
        "https://styles.mydomain.xyz/{{ states('sensor.map_ver') }}/light.json"
      );
      expect(globalThis.fetch).toHaveBeenCalledWith("https://styles.mydomain.xyz/20260421/light.json");
    });

    it("throws on non-OK HTTP responses", async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      await expect(loadStyle("/static/map/light.json")).rejects.toThrow("404");
    });

    it("accepts inline style objects without fetching", async () => {
      globalThis.fetch = jest.fn();
      const style = await loadStyle({
        version: 8,
        sources: {},
        layers: [],
        sprite: "/local/sprites/custom",
      });

      expect(globalThis.fetch).not.toHaveBeenCalled();
      expect(style.sprite).toBe(`${location.origin}/local/sprites/custom`);
    });

    it("caches fetched style JSON by resolved URL across calls and bypasses when requested", async () => {
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });

      const [first, second] = await Promise.all([
        loadStyle("/static/map/light.json"),
        loadStyle("/static/map/light.json"),
      ]);
      expect(first).toBe(second);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);

      await loadStyle("/static/map/light.json", undefined, { bypassCache: true });
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("createBaseLayer", () => {
    const defaultTileLayer = new TileLayerConfig(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      { maxZoom: 20, maxNativeZoom: 19 },
      null,
      "&copy; OpenStreetMap"
    );

    it("falls back synchronously to raster TileLayer when WebGL2 is unavailable", async () => {
      mockWebGL2(false);
      const map = createMockMap();
      const urlResolver = createMockUrlResolver();
      const createVectorLayerFn = jest.fn();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver,
        darkMode: false,
        createVectorLayerFn,
      });
      await handle.ready;

      expect(createVectorLayerFn).not.toHaveBeenCalled();
      expect(map.addLayer).toHaveBeenCalledTimes(1);
      expect(urlResolver.registerLayer).toHaveBeenCalledWith(expect.anything(), defaultTileLayer.url);
    });

    it("attaches raster TileLayer directly when vectorStyle is null", async () => {
      mockWebGL2(true);
      const map = createMockMap();
      const urlResolver = createMockUrlResolver();
      const createVectorLayerFn = jest.fn();

      const handle = createBaseLayer({
        map,
        vectorStyle: null,
        tileLayer: defaultTileLayer,
        urlResolver,
        darkMode: false,
        createVectorLayerFn,
      });
      await handle.ready;

      expect(createVectorLayerFn).not.toHaveBeenCalled();
      expect(map.addLayer).toHaveBeenCalledTimes(1);
    });

    it("waits for map.whenReady before adding MapLibre layer and prepends it behind existing overlays", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });

      const map = createMockMap({ readyImmediately: false });
      // Simulate an existing WMS/tile_layers overlay already added synchronously to tilePane
      const existingOverlay = document.createElement("div");
      existingOverlay.className = "leaflet-layer";
      map._tilePane.appendChild(existingOverlay);

      const glLayer = createMockGlLayer();
      const createVectorLayerFn = jest.fn(() => glLayer);

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn,
      });

      // Flush fetch microtasks; layer must NOT be added before map.whenReady resolves
      await Promise.resolve();
      await Promise.resolve();
      expect(createVectorLayerFn).not.toHaveBeenCalled();

      map._triggerReady();
      await handle.ready;

      expect(createVectorLayerFn).toHaveBeenCalledWith(
        expect.objectContaining({
          localIdeographFontFamily: "sans-serif",
          style: expect.objectContaining({ version: 8 }),
        })
      );
      expect(glLayer.addTo).toHaveBeenCalledWith(map);
      // Vector base layer must be prepended before existing overlays in tilePane
      expect(map._tilePane.firstChild).toBe(glLayer._container);
      expect(map._tilePane.lastChild).toBe(existingOverlay);
      expect(map.addLayer).not.toHaveBeenCalled();
    });

    it("passes customAttribution when explicitly configured", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();
      const createVectorLayerFn = jest.fn(() => glLayer);

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("https://styles.mydomain.xyz/light.json"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        customAttribution: "&copy; My Custom Tiles",
        createVectorLayerFn,
      });
      await handle.ready;

      expect(createVectorLayerFn).toHaveBeenCalledWith(
        expect.objectContaining({
          attributionControl: { customAttribution: "&copy; My Custom Tiles" },
        })
      );
    });

    it("falls back to raster TileLayer when style fetch fails (e.g. HA < 2026.9 404)", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });
      const map = createMockMap();
      const createVectorLayerFn = jest.fn();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn,
      });
      await handle.ready;

      expect(createVectorLayerFn).not.toHaveBeenCalled();
      expect(map.addLayer).toHaveBeenCalledTimes(1);
    });

    it("falls back to raster TileLayer and removes partial layer when addTo() throws", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();
      glLayer.addTo.mockImplementation(() => {
        throw new Error("WebGL context refused");
      });

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      expect(glLayer.remove).toHaveBeenCalledTimes(1);
      expect(map.addLayer).toHaveBeenCalledTimes(1);
    });

    it("does not attach a raster fallback when tileLayer is null", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockRejectedValue(new Error("Network error"));
      const map = createMockMap();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("https://styles.mydomain.xyz/light.json"),
        tileLayer: null,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: jest.fn(),
      });
      await handle.ready;

      expect(map.addLayer).not.toHaveBeenCalled();
    });

    it("switches between light and dark styles dynamically and ignores duplicate toggles", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn((url) =>
        Promise.resolve({
          ok: true,
          json: async () => clone(url.includes("dark") ? SAMPLE_DARK_STYLE : SAMPLE_LIGHT_STYLE),
        })
      );
      const map = createMockMap();
      const glLayer = createMockGlLayer();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      // Redundant call should not re-fetch
      handle.setDarkMode(false);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);

      // Switch to dark mode
      handle.setDarkMode(true);
      await new Promise((r) => setTimeout(r, 0));
      expect(globalThis.fetch).toHaveBeenCalledWith("/static/map/dark.json");
      expect(glLayer._glMap.setStyle).toHaveBeenCalledTimes(1);
      expect(glLayer._glMap.setStyle).toHaveBeenCalledWith(
        expect.objectContaining({ layers: SAMPLE_DARK_STYLE.layers })
      );
    });

    it("reloads vector style when a templated entity state changes", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();
      const urlResolver = createMockUrlResolver();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("https://styles.mydomain.xyz/{{ states('input_text.ver') }}/light.json"),
        tileLayer: defaultTileLayer,
        urlResolver,
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      expect(urlResolver._registered).toHaveLength(1);
      urlResolver._registered[0].layer.setUrl("https://styles.mydomain.xyz/v2/light.json");
      await new Promise((r) => setTimeout(r, 0));
      expect(glLayer._glMap.setStyle).toHaveBeenCalledTimes(1);
    });

    it("swaps to raster fallback after CONTEXT_RESTORE_GRACE on unrecovered WebGL context loss", async () => {
      jest.useFakeTimers();
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      glLayer._glMap._emit("webglcontextlost");
      jest.advanceTimersByTime(CONTEXT_RESTORE_GRACE - 1);
      expect(map.addLayer).not.toHaveBeenCalled();

      jest.advanceTimersByTime(1);
      expect(glLayer.remove).toHaveBeenCalledTimes(1);
      expect(map.addLayer).toHaveBeenCalledTimes(1);
    });

    it("keeps vector layer when WebGL context is restored within the grace period", async () => {
      jest.useFakeTimers();
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      glLayer._glMap._emit("webglcontextlost");
      jest.advanceTimersByTime(CONTEXT_RESTORE_GRACE / 2);
      glLayer._glMap._emit("webglcontextrestored");
      jest.advanceTimersByTime(CONTEXT_RESTORE_GRACE * 2);

      expect(glLayer.remove).not.toHaveBeenCalled();
      expect(map.addLayer).not.toHaveBeenCalled();
    });

    it("does not swap while tab is hidden and starts grace timer on becoming visible", async () => {
      jest.useFakeTimers();
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      glLayer._glMap._emit("webglcontextlost");
      jest.advanceTimersByTime(CONTEXT_RESTORE_GRACE * 5);
      expect(map.addLayer).not.toHaveBeenCalled();

      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      document.dispatchEvent(new Event("visibilitychange"));
      jest.advanceTimersByTime(CONTEXT_RESTORE_GRACE);
      expect(map.addLayer).toHaveBeenCalledTimes(1);
    });

    it("cancels mounting cleanly if cleanup() is called before style finishes loading", async () => {
      mockWebGL2(true);
      let resolveFetch;
      globalThis.fetch = jest.fn(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          })
      );
      const map = createMockMap();
      const createVectorLayerFn = jest.fn();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn,
      });

      handle.cleanup();
      resolveFetch({ ok: true, json: async () => clone(SAMPLE_LIGHT_STYLE) });
      await handle.ready;

      expect(createVectorLayerFn).not.toHaveBeenCalled();
      expect(map.addLayer).not.toHaveBeenCalled();
    });

    it("ignores stale out-of-order setDarkMode responses and rolls back on fetch failure", async () => {
      mockWebGL2(true);
      const pending = [];
      let callCount = 0;
      globalThis.fetch = jest.fn(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.resolve({ ok: true, json: async () => clone(SAMPLE_LIGHT_STYLE) });
        }
        return new Promise((resolve, reject) => pending.push({ resolve, reject }));
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      // Toggle dark (slow) then back to light (served from cache): slow dark must be ignored
      handle.setDarkMode(true);
      handle.setDarkMode(false);
      await new Promise((r) => setTimeout(r, 0));
      pending[0].resolve({ ok: true, json: async () => clone(SAMPLE_DARK_STYLE) });
      await new Promise((r) => setTimeout(r, 0));

      expect(glLayer._glMap.setStyle).toHaveBeenCalledTimes(1);
      expect(glLayer._glMap.setStyle).toHaveBeenLastCalledWith(
        expect.objectContaining({ layers: SAMPLE_LIGHT_STYLE.layers })
      );

      // Failed toggle to an uncached dark style rolls back requestedDarkMode so retrying dark works
      const glLayer2 = createMockGlLayer();
      const handle2 = createBaseLayer({
        map: createMockMap(),
        vectorStyle: new VectorStyleConfig({ light: "/static/map/light.json", dark: "/static/map/dark-retry.json" }),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer2,
      });
      await handle2.ready;

      handle2.setDarkMode(true);
      pending[1].reject(new Error("offline"));
      await new Promise((r) => setTimeout(r, 0));

      handle2.setDarkMode(true);
      pending[2].resolve({ ok: true, json: async () => clone(SAMPLE_DARK_STYLE) });
      await new Promise((r) => setTimeout(r, 0));

      expect(glLayer2._glMap.setStyle).toHaveBeenCalledTimes(1);
      expect(glLayer2._glMap.setStyle).toHaveBeenLastCalledWith(
        expect.objectContaining({ layers: SAMPLE_DARK_STYLE.layers })
      );
    });

    it("applies a dark mode toggle that occurred while initial style was loading", async () => {
      mockWebGL2(true);
      let resolveInitial;
      let fetchCalls = 0;
      globalThis.fetch = jest.fn((url) => {
        fetchCalls++;
        if (fetchCalls === 1) {
          return new Promise((resolve) => {
            resolveInitial = resolve;
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => clone(url.includes("dark") ? SAMPLE_DARK_STYLE : SAMPLE_LIGHT_STYLE),
        });
      });

      const map = createMockMap();
      const glLayer = createMockGlLayer();
      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });

      handle.setDarkMode(true);
      resolveInitial({ ok: true, json: async () => clone(SAMPLE_LIGHT_STYLE) });
      await handle.ready;
      await new Promise((r) => setTimeout(r, 0));

      expect(glLayer._glMap.setStyle).toHaveBeenCalledWith(
        expect.objectContaining({ layers: SAMPLE_DARK_STYLE.layers })
      );
    });

    it("cancels pending WebGL context loss swap when map unloads", async () => {
      jest.useFakeTimers();
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn: () => glLayer,
      });
      await handle.ready;

      glLayer._glMap._emit("webglcontextlost");
      map._emit("unload");
      jest.advanceTimersByTime(CONTEXT_RESTORE_GRACE * 2);

      expect(map.addLayer).not.toHaveBeenCalled();
    });

    it("acquires map_tiles token before mounting, passes transformRequest, and refreshes token on 403 error", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });

      const sendMessagePromise = jest
        .fn()
        .mockResolvedValueOnce({ token: "tok-a" })
        .mockResolvedValueOnce({ token: "tok-b" });
      const hass = { connection: { sendMessagePromise } };
      const map = createMockMap();
      const glLayer = createMockGlLayer();
      const createVectorLayerFn = jest.fn(() => glLayer);

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        hass,
        darkMode: false,
        createVectorLayerFn,
      });
      await handle.ready;

      expect(sendMessagePromise).toHaveBeenCalledTimes(1);
      expect(createVectorLayerFn).toHaveBeenCalledWith(
        expect.objectContaining({ transformRequest: resolveWorkerRequest })
      );
      expect(resolveWorkerRequest("/api/map_tiles/tilejson.json")).toEqual({
        url: `${location.origin}/api/map_tiles/tilejson.json`,
        headers: { "X-Map-Tiles-Token": "tok-a" },
      });

      // Non-403 error must NOT refresh token
      const errorListeners = glLayer._glMap.on.mock.calls.filter(([ev]) => ev === "error").map(([, cb]) => cb);
      errorListeners.forEach((cb) => cb({ error: { status: 500 } }));
      expect(sendMessagePromise).toHaveBeenCalledTimes(1);

      // 403 error refreshes token
      errorListeners.forEach((cb) => cb({ error: { status: 403 } }));
      await new Promise((r) => setTimeout(r, 0));
      expect(sendMessagePromise).toHaveBeenCalledTimes(2);
      expect(resolveWorkerRequest("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-b");
    });

    it("resolves templated attribution on raster fallback and handles maps without whenReady", async () => {
      mockWebGL2(false);
      const map = { addLayer: jest.fn() };
      await expect(whenMapReady(map)).resolves.toBeUndefined();

      const urlResolver = {
        resolveUrl: jest.fn((u) => u.replace("{{ states('sensor.attr') }}", "Custom Credit")),
        registerLayer: jest.fn(),
      };
      const tileLayer = new TileLayerConfig(
        "https://tiles.example.com/{z}/{x}/{y}.png",
        { maxZoom: 20 },
        null,
        "&copy; {{ states('sensor.attr') }}"
      );

      const handle = createBaseLayer({
        map,
        vectorStyle: null,
        tileLayer,
        urlResolver,
      });
      await handle.ready;

      expect(map.addLayer).toHaveBeenCalledTimes(1);
      const addedLayer = map.addLayer.mock.calls[0][0];
      expect(addedLayer.options.attribution).toBe("&copy; Custom Credit");
    });

    it("rejects invalid non-string, non-object style inputs in loadStyle", async () => {
      await expect(loadStyle(null)).rejects.toThrow("Invalid vector style");
      await expect(loadStyle(42)).rejects.toThrow("Invalid vector style");
    });

    it("caps active WebGL contexts at MAX_WEBGL_CONTEXTS and falls back cleanly to raster tiles", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });

      const handles = [];
      const maps = [];
      const createVectorLayerFn = jest.fn(() => createMockGlLayer());

      for (let i = 0; i < MAX_WEBGL_CONTEXTS + 2; i++) {
        const map = createMockMap();
        maps.push(map);
        const handle = createBaseLayer({
          map,
          vectorStyle: new VectorStyleConfig("ha"),
          tileLayer: defaultTileLayer,
          urlResolver: createMockUrlResolver(),
          createVectorLayerFn,
        });
        await handle.ready;
        handles.push(handle);
      }

      expect(createVectorLayerFn).toHaveBeenCalledTimes(MAX_WEBGL_CONTEXTS);
      // Overflow cards fall back to raster tiles immediately
      expect(maps[MAX_WEBGL_CONTEXTS].addLayer).toHaveBeenCalledTimes(1);
      expect(maps[MAX_WEBGL_CONTEXTS + 1].addLayer).toHaveBeenCalledTimes(1);

      // Cleaning up an active card frees a slot for a new vector card
      handles[0].cleanup();
      const extraMap = createMockMap();
      const extraHandle = createBaseLayer({
        map: extraMap,
        vectorStyle: new VectorStyleConfig("ha"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        createVectorLayerFn,
      });
      await extraHandle.ready;
      expect(createVectorLayerFn).toHaveBeenCalledTimes(MAX_WEBGL_CONTEXTS + 1);
      expect(extraMap.addLayer).not.toHaveBeenCalled();
    });

    it("evicts off-screen WebGL layers when at capacity and re-mounts them when scrolled back into view", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => clone(SAMPLE_LIGHT_STYLE),
      });

      const origIO = globalThis.IntersectionObserver;
      const observers = [];
      globalThis.IntersectionObserver = jest.fn((cb) => {
        const inst = { cb, observe: jest.fn(), disconnect: jest.fn() };
        observers.push(inst);
        return inst;
      });

      try {
        const glLayers = [];
        const createVectorLayerFn = jest.fn(() => {
          const gl = createMockGlLayer();
          glLayers.push(gl);
          return gl;
        });

        for (let i = 0; i < MAX_WEBGL_CONTEXTS; i++) {
          const container = document.createElement("div");
          const map = createMockMap();
          map.getContainer = () => container;
          const handle = createBaseLayer({
            map,
            vectorStyle: new VectorStyleConfig("ha"),
            tileLayer: defaultTileLayer,
            urlResolver: createMockUrlResolver(),
            createVectorLayerFn,
          });
          await handle.ready;
        }

        // Scroll card #0 off-screen
        observers[0].cb([{ isIntersecting: false }]);

        // Mounting a new visible card evicts card #0 cleanly instead of falling back to raster
        const nextMap = createMockMap();
        nextMap.getContainer = () => document.createElement("div");
        const nextHandle = createBaseLayer({
          map: nextMap,
          vectorStyle: new VectorStyleConfig("ha"),
          tileLayer: defaultTileLayer,
          urlResolver: createMockUrlResolver(),
          createVectorLayerFn,
        });
        await nextHandle.ready;

        expect(glLayers[0].remove).toHaveBeenCalledTimes(1);
        expect(createVectorLayerFn).toHaveBeenCalledTimes(MAX_WEBGL_CONTEXTS + 1);
        expect(nextMap.addLayer).not.toHaveBeenCalled();

        // Scroll card #1 off-screen and card #0 back into view -> card #0 re-mounts vector
        observers[1].cb([{ isIntersecting: false }]);
        observers[0].cb([{ isIntersecting: true }]);

        expect(glLayers[1].remove).toHaveBeenCalledTimes(1);
        expect(createVectorLayerFn).toHaveBeenCalledTimes(MAX_WEBGL_CONTEXTS + 2);
      } finally {
        globalThis.IntersectionObserver = origIO;
      }
    });

    describe("after it was suspended off-screen", () => {
      const settle = () => new Promise((r) => setTimeout(r, 0));
      const origIO = globalThis.IntersectionObserver;
      let scroll, mounted, urlResolver, version;

      const mount = async (style) => {
        const map = createMockMap();
        map.getContainer = () => document.createElement("div");
        urlResolver = createMockUrlResolver();
        urlResolver.resolveUrl = (url) => url.replace("{{ states('sensor.version') }}", version);
        const handle = createBaseLayer({
          map,
          vectorStyle: new VectorStyleConfig(style),
          tileLayer: defaultTileLayer,
          urlResolver,
          createVectorLayerFn: ({ style: { url } }) => {
            const layer = createMockGlLayer();
            mounted.push([url]);
            layer._glMap.setStyle.mockImplementation((next) => mounted.at(-1).push(next.url));
            return layer;
          },
        });
        await handle.ready;
        return handle;
      };
      const suspend = () => {
        scroll([{ isIntersecting: false }]);
        for (let i = 0; i < MAX_WEBGL_CONTEXTS; i++) {
          acquireWebGLOverlaySlot();
        }
        releaseWebGLOverlaySlot();
      };

      beforeEach(() => {
        mockWebGL2(true);
        mounted = [];
        version = "v1";
        // The style is its own URL, to tell them apart.
        globalThis.fetch = jest.fn(async (url) => ({ ok: true, json: async () => ({ version: 8, url }) }));
        globalThis.IntersectionObserver = jest.fn((cb) => {
          scroll = cb;
          return { observe: jest.fn(), disconnect: jest.fn() };
        });
      });

      afterEach(() => {
        globalThis.IntersectionObserver = origIO;
      });

      it("comes back in the dark mode it was switched to", async () => {
        const handle = await mount("ha");
        handle.setDarkMode(true);
        await settle();
        expect(mounted).toEqual([["/static/map/light.json", "/static/map/dark.json"]]);

        suspend();
        scroll([{ isIntersecting: true }]);
        await settle();
        expect(mounted[1]).toEqual(["/static/map/dark.json"]);
      });

      it("comes back in dark mode when the style was still loading", async () => {
        const handle = await mount("ha");
        handle.setDarkMode(true);
        suspend();
        await settle();
        scroll([{ isIntersecting: true }]);
        await settle();
        expect(mounted).toEqual([["/static/map/light.json"], ["/static/map/dark.json"]]);
      });

      it("reloads a style whose template changed in the meantime", async () => {
        await mount("/styles/{{ states('sensor.version') }}.json");
        suspend();
        version = "v2";
        urlResolver._registered[0].layer.setUrl("/styles/v2.json");
        scroll([{ isIntersecting: true }]);
        await settle();
        expect(mounted.map((styles) => styles.at(-1))).toEqual(["/styles/v1.json", "/styles/v2.json"]);

        // Only once
        const { length } = mounted[1];
        suspend();
        scroll([{ isIntersecting: true }]);
        await settle();
        expect(mounted[2]).toEqual(["/styles/v2.json"]);
        expect(mounted[1]).toHaveLength(length);
      });
    });

    it("applies mapStyle presets (fetching dark base for dark-only neon and transforming layers)", async () => {
      mockWebGL2(true);
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          version: 8,
          sources: {},
          layers: [
            { id: "background", type: "background", paint: { "background-color": "#191b2c" } },
            { id: "water", type: "fill", paint: { "fill-color": "#27357a" } },
          ],
        }),
      });
      const map = createMockMap();
      const glLayer = createMockGlLayer();
      const createVectorLayerFn = jest.fn(() => glLayer);

      const handle = createBaseLayer({
        map,
        vectorStyle: new VectorStyleConfig("ha"),
        mapStyle: new MapStyleConfig("neon"),
        tileLayer: defaultTileLayer,
        urlResolver: createMockUrlResolver(),
        darkMode: false,
        createVectorLayerFn,
      });
      await handle.ready;

      // Dark-only neon fetches /static/map/dark.json even when darkMode is false
      expect(globalThis.fetch).toHaveBeenCalledWith("/static/map/dark.json");
      const passedStyle = createVectorLayerFn.mock.calls[0][0].style;
      expect(passedStyle.layers[0].paint["background-color"]).not.toBe("#191b2c");

      // Switching theme mode on dark-only neon does not trigger redundant setStyle
      handle.setDarkMode(true);
      await new Promise((r) => setTimeout(r, 0));
      expect(glLayer._glMap.setStyle).not.toHaveBeenCalled();
    });
  });
});
