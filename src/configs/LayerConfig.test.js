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

    it("takes one icon per state from { on, off }", () => {
      const layerConfig = new LayerConfig("url", {}, null, null, "Satellite", false, { on: "mdi:satellite-variant", off: " mdi:map-outline " });
      expect(layerConfig.buttonIcon).toBe("mdi:satellite-variant");
      expect(layerConfig.buttonIconOff).toBe("mdi:map-outline");
    });

    it("falls back to the default on-icon and no off-icon in the object form", () => {
      const layerConfig = new LayerConfig("url", {}, null, null, "Satellite", false, { off: "mdi:map-outline" });
      expect(layerConfig.buttonIcon).toBe("mdi:layers");
      expect(layerConfig.buttonIconOff).toBe("mdi:map-outline");
      expect(new LayerConfig("url", {}, null, null, "Satellite", false, { on: "mdi:satellite-variant" }).buttonIconOff).toBeNull();
    });

    it("has no off-icon for the single-icon forms", () => {
      expect(new LayerConfig("url", {}, null, null, "Satellite", false, true).buttonIconOff).toBeNull();
      expect(new LayerConfig("url", {}, null, null, "Satellite", false, "mdi:satellite-variant").buttonIconOff).toBeNull();
    });

    it("ignores false, empty and other values", () => {
      [false, "", "  ", 1, {}].forEach((value) => {
        expect(new LayerConfig("url", {}, null, null, "Satellite", false, value).buttonIcon).toBeNull();
      });
    });
  });

  describe("dark_mode_filter", () => {
    it("is on by default and leaves className alone", () => {
      const layerConfig = new LayerConfig("url", { className: "mine" });
      expect(layerConfig.darkModeFilter).toBe(true);
      expect(layerConfig.options.className).toBe("mine");
    });

    it("false adds the opt-out class", () => {
      const layerConfig = new LayerConfig("url", {}, null, null, "Satellite", true, null, false);
      expect(layerConfig.darkModeFilter).toBe(false);
      expect(layerConfig.options.className).toBe("map-card-no-dark-filter");
    });

    it("false keeps an existing className", () => {
      const layerConfig = new LayerConfig("url", { className: "sat-layer" }, null, null, "Satellite", true, null, false);
      expect(layerConfig.options.className).toBe("sat-layer map-card-no-dark-filter");
    });

    it("does not change the options object it was given", () => {
      const options = { className: "sat-layer" };
      new LayerConfig("url", options, null, null, "Satellite", true, null, false);
      expect(options.className).toBe("sat-layer");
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
