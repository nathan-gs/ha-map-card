import LayerConfig from "./LayerConfig";
import { describe, expect, it } from "@jest/globals";

describe("LayerConfig", () => {
  describe("button", () => {
    it("has no button by default", () => {
      expect(new LayerConfig("url", {}).buttonIcon).toBeNull();
    });

    it("uses the default icon for button: true", () => {
      expect(new LayerConfig("url", {}, null, null, "Satellite", false, true).buttonIcon).toBe("mdi:layers");
    });

    it("uses a given icon", () => {
      expect(new LayerConfig("url", {}, null, null, "Satellite", false, " mdi:satellite-variant ").buttonIcon).toBe("mdi:satellite-variant");
    });

    it("ignores false, empty and other values", () => {
      [false, "", "  ", 1, {}].forEach((value) => {
        expect(new LayerConfig("url", {}, null, null, "Satellite", false, value).buttonIcon).toBeNull();
      });
    });
  });

  describe("constructor", () => {
    it("without history", () => {
      const layerConfig = new LayerConfig(
        "url",
        { key: "value" },
        null,
        "attribution"
      );
      expect(layerConfig.url).toBe("url");
      expect(layerConfig.options.key).toBe("value");
      expect(layerConfig.options.attribution).toBe("attribution");
      expect(layerConfig.historyProperty).toBeUndefined();
      expect(layerConfig.historyForceMidnight).toBeUndefined();
      expect(layerConfig.historySourceSuffix).toBeUndefined();
    });

    it("with history", () => {
      const historyConfig = {
        property: "dateTime",
        source: "entity.myEntity",
        suffix: "suffix",
        force_midnight: true,
      };
      const layerConfig = new LayerConfig(
        "url",
        { key: "value" },
        historyConfig,
        "attribution"
      );
      expect(layerConfig.url).toBe("url");
      expect(layerConfig.options.key).toBe("value");
      expect(layerConfig.options.attribution).toBe("attribution");
      expect(layerConfig.historyProperty).toBe("dateTime");
      expect(layerConfig.historyForceMidnight).toBe(true);
      expect(layerConfig.historySourceSuffix).toBe("suffix");
    });
  });
});
