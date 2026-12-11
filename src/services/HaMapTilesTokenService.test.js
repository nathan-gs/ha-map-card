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
});
