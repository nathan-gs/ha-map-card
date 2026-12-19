import GeoJsonLayerConfig from "./GeoJsonLayerConfig.js";
import { describe, expect, it } from "@jest/globals";

describe("GeoJsonLayerConfig", () => {
  it("throws when neither entity nor url is provided", () => {
    expect(() => new GeoJsonLayerConfig({})).toThrow(/entity.*url/);
  });

  it("accepts an external url without an entity (#117)", () => {
    const cfg = new GeoJsonLayerConfig({ url: "/local/zones.geojson", color: "#ff7800" });
    expect(cfg.entity).toBeNull();
    expect(cfg.url).toBe("/local/zones.geojson");
    expect(cfg.color).toBe("#ff7800");
  });

  it("applies defaults and returns Leaflet style object", () => {
    const cfg = new GeoJsonLayerConfig({ entity: "sensor.route" });
    expect(cfg.entity).toBe("sensor.route");
    expect(cfg.attribute).toBeNull();
    expect(cfg.getStyle()).toEqual({
      color: "#3388ff",
      weight: 3,
      fillColor: "#3388ff",
      fillOpacity: 0.2,
      opacity: 1.0,
    });
  });

  it("respects custom style options including zero opacities", () => {
    const cfg = new GeoJsonLayerConfig({
      entity: "sensor.zone",
      attribute: "data.geojson",
      color: "#ff0000",
      width: 5,
      fill_color: "#00ff00",
      fill_opacity: 0,
      opacity: 0.5,
    });
    expect(cfg.attribute).toBe("data.geojson");
    expect(cfg.getStyle()).toEqual({
      color: "#ff0000",
      weight: 5,
      fillColor: "#00ff00",
      fillOpacity: 0,
      opacity: 0.5,
    });
  });

  it("preserves width: 0 instead of defaulting to 3", () => {
    const cfg = new GeoJsonLayerConfig({ entity: "sensor.zone", width: 0 });
    expect(cfg.width).toBe(0);
    expect(cfg.getStyle().weight).toBe(0);
  });

  it("supports format and precision / polyline_precision options (#108)", () => {
    const defaultCfg = new GeoJsonLayerConfig({ entity: "sensor.strava" });
    expect(defaultCfg.format).toBe("auto");
    expect(defaultCfg.precision).toBe(5);

    const polyCfg = new GeoJsonLayerConfig({
      entity: "sensor.strava",
      attribute: "summary_polyline",
      format: "polyline",
      precision: 6,
    });
    expect(polyCfg.format).toBe("polyline");
    expect(polyCfg.precision).toBe(6);

    const aliasCfg = new GeoJsonLayerConfig({
      entity: "sensor.strava",
      polyline_precision: 6,
      format: "invalid",
    });
    expect(aliasCfg.format).toBe("auto");
    expect(aliasCfg.precision).toBe(6);
  });
});
