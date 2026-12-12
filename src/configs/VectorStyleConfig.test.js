import { describe, expect, it } from "@jest/globals";
import VectorStyleConfig, { HA_VECTOR_STYLES } from "./VectorStyleConfig.js";

describe("VectorStyleConfig", () => {
  it("resolves the 'ha' preset to Home Assistant's light and dark styles", () => {
    const cfg = new VectorStyleConfig("ha");
    expect(cfg.light).toBe(HA_VECTOR_STYLES.light);
    expect(cfg.dark).toBe(HA_VECTOR_STYLES.dark);
    expect(cfg.hasDarkVariant).toBe(true);
    expect(cfg.getStyle(false)).toBe("/static/map/light.json");
    expect(cfg.getStyle(true)).toBe("/static/map/dark.json");
  });

  it("uses a single custom URL for both light and dark modes", () => {
    const url = "https://styles.mydomain.xyz/light.json";
    const cfg = new VectorStyleConfig(url);
    expect(cfg.light).toBe(url);
    expect(cfg.dark).toBe(url);
    expect(cfg.hasDarkVariant).toBe(false);
    expect(cfg.getStyle(false)).toBe(url);
    expect(cfg.getStyle(true)).toBe(url);
  });

  it("supports separate light and dark style URLs", () => {
    const cfg = new VectorStyleConfig({
      light: "https://styles.mydomain.xyz/light.json",
      dark: "https://styles.mydomain.xyz/dark.json",
    });
    expect(cfg.hasDarkVariant).toBe(true);
    expect(cfg.getStyle(false)).toBe("https://styles.mydomain.xyz/light.json");
    expect(cfg.getStyle(true)).toBe("https://styles.mydomain.xyz/dark.json");
  });

  it("falls back to the provided mode when only light or dark is given", () => {
    const lightOnly = new VectorStyleConfig({ light: "https://styles.mydomain.xyz/light.json" });
    expect(lightOnly.hasDarkVariant).toBe(false);
    expect(lightOnly.getStyle(true)).toBe("https://styles.mydomain.xyz/light.json");

    const darkOnly = new VectorStyleConfig({ dark: "https://styles.mydomain.xyz/dark.json" });
    expect(darkOnly.hasDarkVariant).toBe(false);
    expect(darkOnly.getStyle(false)).toBe("https://styles.mydomain.xyz/dark.json");
  });

  it("supports 'ha' preset inside light/dark object entries", () => {
    const cfg = new VectorStyleConfig({
      light: "ha",
      dark: "https://styles.mydomain.xyz/dark.json",
    });
    expect(cfg.light).toBe("/static/map/light.json");
    expect(cfg.dark).toBe("https://styles.mydomain.xyz/dark.json");
    expect(cfg.hasDarkVariant).toBe(true);
  });

  it("supports inline MapLibre style objects", () => {
    const inlineStyle = { version: 8, sources: {}, layers: [] };
    const cfg = new VectorStyleConfig(inlineStyle);
    expect(cfg.light).toBe(inlineStyle);
    expect(cfg.dark).toBe(inlineStyle);
    expect(cfg.hasDarkVariant).toBe(false);

    const lightInline = { version: 8, sources: {}, layers: [{ id: "l" }] };
    const darkInline = { version: 8, sources: {}, layers: [{ id: "d" }] };
    const themedInline = new VectorStyleConfig({ light: lightInline, dark: darkInline });
    expect(themedInline.hasDarkVariant).toBe(true);
    expect(themedInline.getStyle(false)).toBe(lightInline);
    expect(themedInline.getStyle(true)).toBe(darkInline);
  });

  it("falls back when one side of a light/dark object is whitespace", () => {
    const cfg = new VectorStyleConfig({
      light: "   ",
      dark: "https://styles.mydomain.xyz/dark.json",
    });
    expect(cfg.light).toBe("https://styles.mydomain.xyz/dark.json");
    expect(cfg.dark).toBe("https://styles.mydomain.xyz/dark.json");
    expect(cfg.hasDarkVariant).toBe(false);
  });

  it("throws on empty or invalid inputs", () => {
    expect(() => new VectorStyleConfig("")).toThrow();
    expect(() => new VectorStyleConfig("   ")).toThrow();
    expect(() => new VectorStyleConfig({})).toThrow();
    expect(() => new VectorStyleConfig([])).toThrow();
    expect(() => new VectorStyleConfig(123)).toThrow();
  });
});
