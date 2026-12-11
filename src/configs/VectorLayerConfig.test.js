import { describe, expect, it } from "@jest/globals";
import VectorLayerConfig from "./VectorLayerConfig.js";

describe("VectorLayerConfig", () => {
  it("parses an object with style, name, visible, and options", () => {
    const cfg = new VectorLayerConfig({
      style: {
        light: "https://styles.example.com/transit-light.json",
        dark: "https://styles.example.com/transit-dark.json",
      },
      name: "Transit",
      visible: false,
      options: { opacity: 0.7, zIndex: 5 },
    });

    expect(cfg.style.light).toBe("https://styles.example.com/transit-light.json");
    expect(cfg.style.dark).toBe("https://styles.example.com/transit-dark.json");
    expect(cfg.name).toBe("Transit");
    expect(cfg.visible).toBe(false);
    expect(cfg.options).toEqual({ opacity: 0.7, zIndex: 5 });
  });

  it("accepts 'url' as an alias for 'style' and defaults visible to true", () => {
    const cfg = new VectorLayerConfig({
      url: "https://styles.example.com/overlay.json",
      name: "Overlay",
    });

    expect(cfg.style.light).toBe("https://styles.example.com/overlay.json");
    expect(cfg.visible).toBe(true);
    expect(cfg.options).toEqual({});
  });

  it("accepts a bare string shorthand", () => {
    const cfg = new VectorLayerConfig("ha");
    expect(cfg.style.light).toBe("/static/map/light.json");
    expect(cfg.style.dark).toBe("/static/map/dark.json");
    expect(cfg.name).toBeNull();
    expect(cfg.visible).toBe(true);
  });

  it("throws when neither style nor url is provided", () => {
    expect(() => new VectorLayerConfig({ name: "Empty" })).toThrow();
    expect(() => new VectorLayerConfig(null)).toThrow();
  });
});
