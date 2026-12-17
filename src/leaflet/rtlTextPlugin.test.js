import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ensureRTLTextPlugin, resetRTLTextPluginRegistration } from "./rtlTextPlugin.js";

describe("ensureRTLTextPlugin", () => {
  beforeEach(() => {
    resetRTLTextPluginRegistration();
  });

  it("registers the bundled plugin lazily via a blob URL once", () => {
    const setRTLTextPlugin = jest.fn(() => Promise.resolve());
    const getRTLTextPluginStatus = jest.fn(() => "unavailable");
    const createObjectURL = jest.fn(() => "blob:rtl-plugin");

    ensureRTLTextPlugin({
      maplibre: { setRTLTextPlugin, getRTLTextPluginStatus },
      source: "/* rtl plugin */",
      urlApi: { createObjectURL },
    });
    // Second call is a no-op.
    ensureRTLTextPlugin({
      maplibre: { setRTLTextPlugin, getRTLTextPluginStatus },
      source: "/* rtl plugin */",
      urlApi: { createObjectURL },
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect(setRTLTextPlugin).toHaveBeenCalledTimes(1);
    expect(setRTLTextPlugin).toHaveBeenCalledWith("blob:rtl-plugin", true);
  });

  it("skips registration when MapLibre already has a plugin registered", () => {
    const setRTLTextPlugin = jest.fn();
    const getRTLTextPluginStatus = jest.fn(() => "deferred");
    const createObjectURL = jest.fn();

    ensureRTLTextPlugin({
      maplibre: { setRTLTextPlugin, getRTLTextPluginStatus },
      source: "/* rtl plugin */",
      urlApi: { createObjectURL },
    });

    expect(createObjectURL).not.toHaveBeenCalled();
    expect(setRTLTextPlugin).not.toHaveBeenCalled();
  });

  it("skips registration when plugin source is empty", () => {
    const setRTLTextPlugin = jest.fn();
    const createObjectURL = jest.fn();

    ensureRTLTextPlugin({
      maplibre: { setRTLTextPlugin, getRTLTextPluginStatus: () => "unavailable" },
      source: "",
      urlApi: { createObjectURL },
    });

    expect(createObjectURL).not.toHaveBeenCalled();
    expect(setRTLTextPlugin).not.toHaveBeenCalled();
  });

  it("does not throw if setRTLTextPlugin throws or rejects", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const setRTLTextPlugin = jest.fn(() => Promise.reject(new Error("blocked")));
    const createObjectURL = jest.fn(() => "blob:rtl-plugin");

    expect(() =>
      ensureRTLTextPlugin({
        maplibre: { setRTLTextPlugin, getRTLTextPluginStatus: () => "unavailable" },
        source: "/* rtl plugin */",
        urlApi: { createObjectURL },
      })
    ).not.toThrow();

    await Promise.resolve();
    warnSpy.mockRestore();
  });
});
