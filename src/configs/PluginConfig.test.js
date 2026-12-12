import PluginConfig from "./PluginConfig.js";
import { describe, expect, it } from "@jest/globals";

describe("PluginConfig", () => {
  it("stores hacs, url, name, and shallow-copied options", () => {
    const options = { apiKey: "abc", style: "streets" };
    const cfg = new PluginConfig(
      { module: "my-plugin", file: "plugin.js" },
      "/local/plugin.js",
      "my-plugin",
      options
    );

    expect(cfg.hacs).toEqual({ module: "my-plugin", file: "plugin.js" });
    expect(cfg.url).toBe("/local/plugin.js");
    expect(cfg.name).toBe("my-plugin");
    expect(cfg.options).toEqual(options);
    expect(cfg.options).not.toBe(options);
  });

  it("defaults options to an empty object when omitted", () => {
    const cfg = new PluginConfig(undefined, "/local/p.js", "p", undefined);
    expect(cfg.options).toEqual({});
  });
});
