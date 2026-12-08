import GeoJsonLayerConfig from "./GeoJsonLayerConfig.js";
import { describe, expect, it } from "@jest/globals";

describe("GeoJsonLayerConfig", () => {
  it("throws when entity is missing", () => {
    expect(() => new GeoJsonLayerConfig({})).toThrow(/entity/);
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
});
