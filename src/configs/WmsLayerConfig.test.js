import { describe, expect, it } from "@jest/globals";
import WmsLayerConfig from "./WmsLayerConfig.js";
import LayerConfig from "./LayerConfig.js";

describe("WmsLayerConfig", () => {
  it("extends LayerConfig and preserves constructor options", () => {
    const config = new WmsLayerConfig(
      "https://wms.example.com/service",
      { layers: "radar", format: "image/png" },
      { property: "TIME", force_midnight: true },
      "Radar",
      "Weather",
      true
    );
    expect(config).toBeInstanceOf(LayerConfig);
    expect(config.url).toBe("https://wms.example.com/service");
    expect(config.options.layers).toBe("radar");
    expect(config.historyProperty).toBe("TIME");
    expect(config.historyForceMidnight).toBe(true);
    expect(config.name).toBe("Weather");
    expect(config.visible).toBe(true);
  });
});
