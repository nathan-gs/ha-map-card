import { describe, expect, it } from "@jest/globals";
import TileLayerConfig from "./TileLayerConfig.js";
import LayerConfig from "./LayerConfig.js";

describe("TileLayerConfig", () => {
  it("extends LayerConfig and preserves constructor options", () => {
    const config = new TileLayerConfig(
      "https://tile.example.com/{z}/{x}/{y}.png",
      { maxZoom: 19 },
      "TIME",
      "Example",
      "Streets",
      false
    );
    expect(config).toBeInstanceOf(LayerConfig);
    expect(config.url).toBe("https://tile.example.com/{z}/{x}/{y}.png");
    expect(config.options.maxZoom).toBe(19);
    expect(config.options.attribution).toBe("Example");
    expect(config.historyProperty).toBe("TIME");
    expect(config.name).toBe("Streets");
    expect(config.visible).toBe(false);
  });
});
