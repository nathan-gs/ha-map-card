import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import VectorLayerConfig from "../configs/VectorLayerConfig.js";
import VectorLayer from "./VectorLayer.js";
import { resetWebGL2SupportCache } from "./BaseLayer.js";
import { resetMapTilesTokenCache } from "../services/HaMapTilesTokenService.js";

jest.mock("../util/Logger.js");

const clone = (obj) => JSON.parse(JSON.stringify(obj));

const LIGHT_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: "light-layer", type: "background" }],
};

const DARK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: "dark-layer", type: "background" }],
};

const mockWebGL2 = (supported) => {
  resetWebGL2SupportCache();
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((type) => {
    if (type !== "webgl2" || !supported) return null;
    return { getExtension: jest.fn(() => ({ loseContext: jest.fn() })) };
  });
};

const createMockMap = () => ({
  whenReady: jest.fn((cb) => cb()),
});

const createMockGlLayer = () => {
  const container = document.createElement("div");
  const glMap = { setStyle: jest.fn(), on: jest.fn() };
  const layer = {
    addTo: jest.fn(() => layer),
    remove: jest.fn(),
    getContainer: jest.fn(() => container),
    getMaplibreMap: jest.fn(() => glMap),
    _container: container,
    _glMap: glMap,
  };
  return layer;
};

describe("VectorLayer", () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    resetWebGL2SupportCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetMapTilesTokenCache();
    jest.restoreAllMocks();
  });

  it("mounts MapLibre GL overlay on onAdd, applies opacity/zIndex, and removes cleanly on onRemove", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => clone(LIGHT_STYLE),
    });

    const map = createMockMap();
    const glLayer = createMockGlLayer();
    const createVectorLayerFn = jest.fn(() => glLayer);
    const cfg = new VectorLayerConfig({
      style: "https://styles.example.com/transit.json",
      options: { opacity: 0.6, zIndex: 10, padding: 0.2 },
    });

    const layer = new VectorLayer(cfg, { createVectorLayerFn });
    layer.onAdd(map);
    await layer.ready;

    expect(createVectorLayerFn).toHaveBeenCalledWith(
      expect.objectContaining({
        localIdeographFontFamily: "sans-serif",
        padding: 0.2,
        style: expect.objectContaining({ version: 8 }),
      })
    );
    expect(glLayer.addTo).toHaveBeenCalledWith(map);
    expect(glLayer._container.style.opacity).toBe("0.6");
    expect(glLayer._container.style.zIndex).toBe("10");

    layer.onRemove(map);
    expect(glLayer.remove).toHaveBeenCalledTimes(1);
  });

  it("skips mounting safely when WebGL2 is unavailable", () => {
    mockWebGL2(false);
    const createVectorLayerFn = jest.fn();
    const cfg = new VectorLayerConfig("https://styles.example.com/transit.json");
    const layer = new VectorLayer(cfg, { createVectorLayerFn });

    layer.onAdd(createMockMap());
    expect(createVectorLayerFn).not.toHaveBeenCalled();
  });

  it("switches light/dark styles dynamically via setDarkMode", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn((url) =>
      Promise.resolve({
        ok: true,
        json: async () => clone(url.includes("dark") ? DARK_STYLE : LIGHT_STYLE),
      })
    );

    const glLayer = createMockGlLayer();
    const cfg = new VectorLayerConfig({
      style: {
        light: "https://styles.example.com/light.json",
        dark: "https://styles.example.com/dark.json",
      },
    });
    const layer = new VectorLayer(cfg, {
      darkMode: false,
      createVectorLayerFn: () => glLayer,
    });

    layer.onAdd(createMockMap());
    await layer.ready;

    layer.setDarkMode(true);
    await new Promise((r) => setTimeout(r, 0));

    expect(globalThis.fetch).toHaveBeenCalledWith("https://styles.example.com/dark.json");
    expect(glLayer._glMap.setStyle).toHaveBeenCalledWith(
      expect.objectContaining({ layers: DARK_STYLE.layers })
    );
  });

  it("does not mount if removed via layer control before initial style finishes loading", async () => {
    mockWebGL2(true);
    let resolveFetch;
    globalThis.fetch = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    const createVectorLayerFn = jest.fn();
    const cfg = new VectorLayerConfig("https://styles.example.com/transit.json");
    const layer = new VectorLayer(cfg, { createVectorLayerFn });
    const map = createMockMap();

    layer.onAdd(map);
    layer.onRemove(map);
    resolveFetch({ ok: true, json: async () => clone(LIGHT_STYLE) });
    await layer.ready;

    expect(createVectorLayerFn).not.toHaveBeenCalled();
  });

  it("reloads style when a templated entity changes via urlResolver", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => clone(LIGHT_STYLE),
    });

    const registered = [];
    const urlResolver = {
      resolveUrl: jest.fn((u) => u),
      registerLayer: jest.fn((l, t) => registered.push({ l, t })),
    };
    const glLayer = createMockGlLayer();
    const cfg = new VectorLayerConfig("https://styles.example.com/{{ states('input_text.ver') }}.json");
    const layer = new VectorLayer(cfg, {
      urlResolver,
      createVectorLayerFn: () => glLayer,
    });

    layer.onAdd(createMockMap());
    await layer.ready;

    expect(registered).toHaveLength(1);
    registered[0].l.setUrl("https://styles.example.com/v2.json");
    await new Promise((r) => setTimeout(r, 0));

    expect(glLayer._glMap.setStyle).toHaveBeenCalledTimes(1);
  });

  it("can be toggled off and back on via layer control without duplicating template registrations", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => clone(LIGHT_STYLE),
    });

    const urlResolver = {
      resolveUrl: jest.fn((u) => u),
      registerLayer: jest.fn(),
    };
    const glLayer1 = createMockGlLayer();
    const glLayer2 = createMockGlLayer();
    const createVectorLayerFn = jest.fn().mockReturnValueOnce(glLayer1).mockReturnValueOnce(glLayer2);
    const cfg = new VectorLayerConfig("https://styles.example.com/transit.json");
    const layer = new VectorLayer(cfg, { urlResolver, createVectorLayerFn });
    const map = createMockMap();

    layer.onAdd(map);
    await layer.ready;
    expect(glLayer1.addTo).toHaveBeenCalledTimes(1);

    layer.onRemove(map);
    expect(glLayer1.remove).toHaveBeenCalledTimes(1);

    layer.onAdd(map);
    await layer.ready;
    expect(glLayer2.addTo).toHaveBeenCalledTimes(1);
    expect(urlResolver.registerLayer).toHaveBeenCalledTimes(1);
  });

  it("handles fetch failures and addTo errors gracefully without throwing", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, statusText: "Error" });

    const createVectorLayerFn = jest.fn();
    const cfg = new VectorLayerConfig("https://styles.example.com/broken.json");
    const layer = new VectorLayer(cfg, { createVectorLayerFn });

    layer.onAdd(createMockMap());
    await layer.ready;
    expect(createVectorLayerFn).not.toHaveBeenCalled();

    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => clone(LIGHT_STYLE) });
    const failingLayer = createMockGlLayer();
    failingLayer.addTo.mockImplementation(() => {
      throw new Error("WebGL init failed");
    });
    const layer2 = new VectorLayer(cfg, { createVectorLayerFn: () => failingLayer });

    layer2.onAdd(createMockMap());
    await layer2.ready;
    expect(failingLayer.remove).toHaveBeenCalledTimes(1);
  });

  it("applies dark mode change requested before initial mount completes and ignores single-variant toggles", async () => {
    mockWebGL2(true);
    let resolveInitial;
    let calls = 0;
    globalThis.fetch = jest.fn((url) => {
      calls++;
      if (calls === 1) {
        return new Promise((resolve) => {
          resolveInitial = resolve;
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => clone(url.includes("dark") ? DARK_STYLE : LIGHT_STYLE),
      });
    });

    const glLayer = createMockGlLayer();
    const cfg = new VectorLayerConfig({
      style: {
        light: "https://styles.example.com/light.json",
        dark: "https://styles.example.com/dark.json",
      },
    });
    const layer = new VectorLayer(cfg, { darkMode: false, createVectorLayerFn: () => glLayer });

    layer.onAdd(createMockMap());
    layer.setDarkMode(true);
    resolveInitial({ ok: true, json: async () => clone(LIGHT_STYLE) });
    await layer.ready;
    await new Promise((r) => setTimeout(r, 0));

    expect(glLayer._glMap.setStyle).toHaveBeenCalledWith(
      expect.objectContaining({ layers: DARK_STYLE.layers })
    );

    // Single-variant layer should not re-fetch on dark mode toggle
    const singleCfg = new VectorLayerConfig("https://styles.example.com/single.json");
    const singleLayer = new VectorLayer(singleCfg, { darkMode: false, createVectorLayerFn: () => createMockGlLayer() });
    singleLayer.onAdd(createMockMap());
    await singleLayer.ready;
    const fetchCountBefore = globalThis.fetch.mock.calls.length;
    singleLayer.setDarkMode(true);
    expect(globalThis.fetch.mock.calls.length).toBe(fetchCountBefore);
  });

  it("composes custom options.transformRequest with root-relative resolution and refreshes token on 403", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => clone(LIGHT_STYLE),
    });

    const sendMessagePromise = jest
      .fn()
      .mockResolvedValueOnce({ token: "tok-v1" })
      .mockResolvedValueOnce({ token: "tok-v2" });
    const hass = { connection: { sendMessagePromise } };
    const userTransform = jest.fn((url) => ({ url: `${url}?custom=1` }));
    const glLayer = createMockGlLayer();
    const createVectorLayerFn = jest.fn(() => glLayer);

    const cfg = new VectorLayerConfig({
      style: "ha",
      options: { transformRequest: userTransform },
    });
    const layer = new VectorLayer(cfg, { hass, createVectorLayerFn });
    layer.onAdd(createMockMap());
    await layer.ready;

    const { transformRequest } = createVectorLayerFn.mock.calls[0][0];
    expect(transformRequest("/api/map_tiles/tilejson.json", "Source")).toEqual({
      url: `${location.origin}/api/map_tiles/tilejson.json?custom=1`,
    });
    expect(userTransform).toHaveBeenCalledWith(`${location.origin}/api/map_tiles/tilejson.json`, "Source");

    // 403 error triggers token refresh
    const errorHandlers = glLayer._glMap.on.mock.calls.filter(([ev]) => ev === "error").map(([, cb]) => cb);
    errorHandlers.forEach((cb) => cb({ error: { status: 403 } }));
    await new Promise((r) => setTimeout(r, 0));
    expect(sendMessagePromise).toHaveBeenCalledTimes(2);
  });

  it("supports inline style objects without fetching and ignores reload() when inactive", async () => {
    mockWebGL2(true);
    globalThis.fetch = jest.fn();
    const glLayer = createMockGlLayer();
    const cfg = new VectorLayerConfig({
      style: { version: 8, sources: {}, layers: [] },
    });
    const layer = new VectorLayer(cfg, { createVectorLayerFn: () => glLayer });

    // Inactive reload is a no-op
    layer.reload();
    expect(glLayer._glMap.setStyle).not.toHaveBeenCalled();

    layer.onAdd(createMockMap());
    await layer.ready;
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(glLayer.addTo).toHaveBeenCalledTimes(1);
    expect(glLayer._container.style.zIndex).toBe("1");

    layer.cleanup();
    expect(glLayer.remove).toHaveBeenCalledTimes(1);
  });
});
