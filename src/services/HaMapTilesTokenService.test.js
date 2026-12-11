import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  ensureMapTilesToken,
  refreshMapTilesToken,
  resetMapTilesTokenCache,
  withMapTilesToken,
} from "./HaMapTilesTokenService.js";

describe("HaMapTilesTokenService", () => {
  afterEach(() => {
    resetMapTilesTokenCache();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("fetches and caches map_tiles/access_token and attaches X-Map-Tiles-Token header on same-origin /api/map_tiles/ requests", async () => {
    const sendMessagePromise = jest.fn().mockResolvedValue({ token: "tok-123" });
    const hass = {
      connection: {
        sendMessagePromise,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      },
    };

    const [t1, t2] = await Promise.all([
      ensureMapTilesToken(hass),
      ensureMapTilesToken(hass),
    ]);
    expect(t1).toBe("tok-123");
    expect(t2).toBe("tok-123");
    expect(sendMessagePromise).toHaveBeenCalledTimes(1);
    expect(sendMessagePromise).toHaveBeenCalledWith({ type: "map_tiles/access_token" });

    expect(withMapTilesToken("/api/map_tiles/tilejson.json")).toEqual({
      url: `${location.origin}/api/map_tiles/tilejson.json`,
      headers: { "X-Map-Tiles-Token": "tok-123" },
    });

    // Non-map_tiles URLs do not receive the token header
    expect(withMapTilesToken("/static/map/fonts/noto/0-255.pbf")).toEqual({
      url: `${location.origin}/static/map/fonts/noto/0-255.pbf`,
    });
    expect(withMapTilesToken("https://tiles.example.com/1/2/3.mvt")).toEqual({
      url: "https://tiles.example.com/1/2/3.mvt",
    });
  });

  it("appends ?token= query param when HA instance origin differs from page origin (e.g. Cast)", async () => {
    const hass = {
      connection: {
        options: { auth: { data: { hassUrl: "https://my-ha.example.com" } } },
        sendMessagePromise: jest.fn().mockResolvedValue({ token: "cast-tok" }),
      },
    };

    await ensureMapTilesToken(hass);
    expect(withMapTilesToken("/api/map_tiles/vector/11/1045/684.mvt")).toEqual({
      url: "https://my-ha.example.com/api/map_tiles/vector/11/1045/684.mvt?token=cast-tok",
    });
  });

  it("refreshes token via refreshMapTilesToken and handles backends without map_tiles/access_token gracefully", async () => {
    const sendMessagePromise = jest
      .fn()
      .mockResolvedValueOnce({ token: "tok-1" })
      .mockResolvedValueOnce({ token: "tok-2" });
    const hass = { connection: { sendMessagePromise } };

    await ensureMapTilesToken(hass);
    expect(withMapTilesToken("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-1");

    await refreshMapTilesToken();
    expect(withMapTilesToken("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-2");

    resetMapTilesTokenCache();
    const unsupportedHass = {
      connection: { sendMessagePromise: jest.fn().mockRejectedValue(new Error("Unknown command")) },
    };
    expect(await ensureMapTilesToken(unsupportedHass)).toBeUndefined();
    expect(withMapTilesToken("/api/map_tiles/tilejson.json")).toEqual({
      url: `${location.origin}/api/map_tiles/tilejson.json`,
    });
  });

  it("refreshes token on the 20-minute interval and on WebSocket ready reconnect", async () => {
    jest.useFakeTimers();
    const listeners = new Map();
    const sendMessagePromise = jest
      .fn()
      .mockResolvedValueOnce({ token: "tok-initial" })
      .mockResolvedValueOnce({ token: "tok-interval" })
      .mockResolvedValueOnce({ token: "tok-reconnect" });

    const connection = {
      sendMessagePromise,
      addEventListener: jest.fn((event, cb) => listeners.set(event, cb)),
      removeEventListener: jest.fn(),
    };

    await ensureMapTilesToken({ connection });
    expect(withMapTilesToken("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-initial");

    // 20-minute interval triggers refresh
    jest.advanceTimersByTime(20 * 60 * 1000);
    await Promise.resolve();
    await Promise.resolve();
    expect(withMapTilesToken("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-interval");

    // WebSocket reconnect ('ready') triggers refresh
    listeners.get("ready")();
    await Promise.resolve();
    await Promise.resolve();
    expect(withMapTilesToken("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-reconnect");
  });

  it("deduplicates concurrent refreshMapTilesToken calls when multiple tiles 403 at once", async () => {
    let resolveRefresh;
    const sendMessagePromise = jest
      .fn()
      .mockResolvedValueOnce({ token: "tok-old" })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRefresh = resolve; }));

    await ensureMapTilesToken({ connection: { sendMessagePromise } });

    const p1 = refreshMapTilesToken();
    const p2 = refreshMapTilesToken();
    const p3 = refreshMapTilesToken();
    resolveRefresh({ token: "tok-new" });
    await Promise.all([p1, p2, p3]);

    expect(sendMessagePromise).toHaveBeenCalledTimes(2);
    expect(withMapTilesToken("/api/map_tiles/tilejson.json").headers["X-Map-Tiles-Token"]).toBe("tok-new");
  });

  it("preserves existing query parameters, strips trailing slash on hassUrl, and handles null hass safely", async () => {
    expect(await ensureMapTilesToken(null)).toBeUndefined();
    expect(await ensureMapTilesToken({})).toBeUndefined();

    const hass = {
      connection: {
        options: { auth: { data: { hassUrl: "https://my-ha.example.com///" } } },
        sendMessagePromise: jest.fn().mockResolvedValue({ token: "tok-q" }),
      },
    };
    await ensureMapTilesToken(hass);

    expect(withMapTilesToken("/api/map_tiles/vector/1/2/3.mvt?v=1")).toEqual({
      url: "https://my-ha.example.com/api/map_tiles/vector/1/2/3.mvt?v=1&token=tok-q",
    });
  });

  it("never sends HA map_tiles tokens to external origins, even if their path starts with /api/map_tiles/", async () => {
    const hass = {
      connection: {
        sendMessagePromise: jest.fn().mockResolvedValue({ token: "secret-ha-token" }),
      },
    };
    await ensureMapTilesToken(hass);

    const externalMvt = withMapTilesToken("https://tiles.mydomain.xyz/20260421/0/0/0.mvt");
    expect(externalMvt).toEqual({ url: "https://tiles.mydomain.xyz/20260421/0/0/0.mvt" });
    expect(externalMvt.headers).toBeUndefined();

    const externalSamePath = withMapTilesToken("https://evil.example.com/api/map_tiles/vector/0/0/0.mvt");
    expect(externalSamePath).toEqual({ url: "https://evil.example.com/api/map_tiles/vector/0/0/0.mvt" });
    expect(externalSamePath.headers).toBeUndefined();
  });
});
