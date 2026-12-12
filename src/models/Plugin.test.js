import { describe, expect, it } from "@jest/globals";
import Plugin from "./Plugin.js";

describe("Plugin", () => {
  it("stores map, name, and options (defaulting to {})", () => {
    const map = { id: "map" };
    const plugin = new Plugin(map, "my-plugin", { foo: "bar" });
    expect(plugin.map).toBe(map);
    expect(plugin.name).toBe("my-plugin");
    expect(plugin.options).toEqual({ foo: "bar" });

    const defaultOpts = new Plugin(map, "default-plugin");
    expect(defaultOpts.options).toEqual({});
  });

  it("provides optional async init() and update() no-ops", async () => {
    const plugin = new Plugin({}, "my-plugin");
    await expect(plugin.init()).resolves.toBeUndefined();
    await expect(plugin.update()).resolves.toBeUndefined();
  });

  it("throws NotImplemented from renderMap() and destroy()", async () => {
    const plugin = new Plugin({}, "my-plugin");
    await expect(plugin.renderMap()).rejects.toThrow("Plugin my-plugin does not implement a renderMap() method!");
    expect(() => plugin.destroy()).toThrow("Plugin my-plugin does not implement a destroy() method!");
  });
});
