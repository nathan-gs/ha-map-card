import MapStyleConfig, { MAP_STYLES, DEFAULT_MAP_STYLE } from "./MapStyleConfig.js";
import Logger from "../util/Logger.js";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("../util/Logger.js");

describe("MapStyleConfig", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("parses all named presets case-insensitively and identifies dark-only neon", () => {
    for (const preset of MAP_STYLES) {
      const cfg = new MapStyleConfig(preset.toUpperCase());
      expect(cfg.base).toBe(preset);
    }

    const def = new MapStyleConfig("default");
    expect(def.isIdentity).toBe(true);
    expect(def.hasDarkVariant).toBe(true);
    expect(def.useDarkBase(false)).toBe(false);
    expect(def.isDarkStyle(false)).toBe(false);
    expect(def.isDarkStyle(true)).toBe(true);

    const neon = new MapStyleConfig("neon");
    expect(neon.isIdentity).toBe(false);
    expect(neon.hasDarkVariant).toBe(false);
    expect(neon.useDarkBase(false)).toBe(true);
    expect(neon.isDarkStyle(false)).toBe(true);
    expect(neon.isDarkStyle(true)).toBe(true);
  });

  it("normalizes snake_case custom style options to camelCase", () => {
    const cfg = new MapStyleConfig({
      base: "muted",
      colors: { road_motorway: "#ff0000", water: "#0000ff" },
      colors_dark: { water: "#000088" },
      recolor: { invert_brightness: true, rotate_hue: 45, saturate: -0.5 },
      layers: { building: false, poi: 15 },
      text: { transform: "uppercase", letter_spacing: 0.1, halo_width: 2, halo_blur: 0 },
    });

    expect(cfg.base).toBe("muted");
    expect(cfg.isIdentity).toBe(false);
    expect(cfg.colors).toEqual({ roadMotorway: "#ff0000", water: "#0000ff" });
    expect(cfg.colorsDark).toEqual({ water: "#000088" });
    expect(cfg.recolor).toEqual({ invertBrightness: true, rotateHue: 45, saturate: -0.5 });
    expect(cfg.layers).toEqual({ building: false, poi: 15 });
    expect(cfg.text).toEqual({ transform: "uppercase", letterSpacing: 0.1, haloWidth: 2, haloBlur: 0 });
    // invert_brightness flips surface darkness while keeping base selection aligned with theme
    expect(cfg.useDarkBase(false)).toBe(false);
    expect(cfg.isDarkStyle(false)).toBe(true);
    expect(cfg.useDarkBase(true)).toBe(true);
    expect(cfg.isDarkStyle(true)).toBe(false);
  });

  it("warns and falls back to default for unknown names or invalid inputs", () => {
    expect(new MapStyleConfig("nonexistent").base).toBe(DEFAULT_MAP_STYLE);
    expect(new MapStyleConfig({ base: "bogus" }).base).toBe(DEFAULT_MAP_STYLE);
    expect(new MapStyleConfig(123).base).toBe(DEFAULT_MAP_STYLE);
    expect(Logger.warn).toHaveBeenCalledTimes(3);
  });
});
