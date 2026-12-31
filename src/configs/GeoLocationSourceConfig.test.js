import GeoLocationSourceConfig from "./GeoLocationSourceConfig.js";
import ColorGradient from "../util/ColorGradient.js";
import { describe, expect, it } from "@jest/globals";

describe("GeoLocationSourceConfig", () => {
  it("parses string source names including 'all'", () => {
    const blitz = new GeoLocationSourceConfig("blitzortung");
    expect(blitz.source).toBe("blitzortung");
    expect(blitz.isAll).toBe(false);
    expect(blitz.options).toEqual({});

    const all = new GeoLocationSourceConfig("  all  ");
    expect(all.source).toBe("all");
    expect(all.isAll).toBe(true);
  });

  it("parses object source config with entity styling options", () => {
    const cfg = new GeoLocationSourceConfig({
      source: "blitzortung",
      display: "icon",
      size: 24,
      color: "yellow",
      icon: "mdi:flash",
      focus_on_fit: false,
      entity: "ignored.override",
    });

    expect(cfg.source).toBe("blitzortung");
    expect(cfg.isAll).toBe(false);
    expect(cfg.options).toEqual({
      display: "icon",
      size: 24,
      color: "yellow",
      icon: "mdi:flash",
      focus_on_fit: false,
    });
  });

  it("throws on missing or invalid source values", () => {
    expect(() => new GeoLocationSourceConfig("")).toThrow(/non-empty/);
    expect(() => new GeoLocationSourceConfig("   ")).toThrow(/non-empty/);
    expect(() => new GeoLocationSourceConfig({})).toThrow(/source/);
    expect(() => new GeoLocationSourceConfig({ source: "" })).toThrow(/source/);
    expect(() => new GeoLocationSourceConfig(null)).toThrow(/Invalid/);
    expect(() => new GeoLocationSourceConfig(42)).toThrow(/Invalid/);
  });

  it("matches only geo_location.* entities with matching source (or any with 'all')", () => {
    const blitz = new GeoLocationSourceConfig("blitzortung");
    expect(blitz.matches("geo_location.strike_1", { attributes: { source: "blitzortung" } })).toBe(true);
    expect(blitz.matches("geo_location.quake_1", { attributes: { source: "usgs_earthquakes_feed" } })).toBe(false);
    expect(blitz.matches("sensor.strike_1", { attributes: { source: "blitzortung" } })).toBe(false);
    expect(blitz.matches("geo_location.strike_1", null)).toBe(false);

    const all = new GeoLocationSourceConfig("all");
    expect(all.matches("geo_location.strike_1", { attributes: { source: "blitzortung" } })).toBe(true);
    expect(all.matches("geo_location.no_source", { attributes: {} })).toBe(true);
    expect(all.matches("person.alice", { attributes: { source: "all" } })).toBe(false);
  });

  it("builds an EntityConfig with merged options and inherited defaults", () => {
    const src = new GeoLocationSourceConfig({
      source: "blitzortung",
      display: "icon",
      size: 16,
      color: "#ffeb3b",
      focus_on_fit: false,
    });
    const entityCfg = src.toEntityConfig("geo_location.lightning_1", {
      historyStart: null,
      historyEnd: "now",
      dateRangeManagerEnabled: false,
      historyColorGradient: ["yellow", "red"],
    });

    expect(entityCfg.id).toBe("geo_location.lightning_1");
    expect(entityCfg.display).toBe("icon");
    expect(entityCfg.size).toBe(16);
    expect(entityCfg.color).toBe("#ffeb3b");
    expect(entityCfg.focusOnFit).toBe(false);
    expect(entityCfg.historyColorGradient).toEqual(ColorGradient.fromConfig(["yellow", "red"]));
  });
});
