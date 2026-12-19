import { applyMapStyle, parseRgba, formatRgba, recolorString } from "./MapStyleTransform.js";
import MapStyleConfig from "../configs/MapStyleConfig.js";
import { describe, expect, it } from "@jest/globals";

const SAMPLE_STYLE = {
  version: 8,
  sources: { osm: { type: "vector", url: "/api/map_tiles/tilejson.json" } },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#f5efe5" } },
    { id: "water-area", "source-layer": "water", type: "fill", paint: { "fill-color": "#b8daec" } },
    { id: "building-fill", "source-layer": "building", type: "fill", paint: { "fill-color": "#eadec7" } },
    {
      id: "road-motorway",
      "source-layer": "roads",
      type: "line",
      paint: {
        "line-color": ["interpolate", ["linear"], ["zoom"], 6, "#f1d6a5", 14, "#e8bd6e"],
      },
    },
    {
      id: "poi-label",
      "source-layer": "poi",
      type: "symbol",
      paint: { "text-color": "#4b473c", "text-halo-color": "rgba(255, 255, 255, 0.8)" },
    },
  ],
};

describe("MapStyleTransform", () => {
  describe("parseRgba, formatRgba, and recolorString", () => {
    it("parses hex, rgb/rgba, and hsl/hsla with alpha preservation", () => {
      expect(parseRgba("#f0a")).toEqual({ r: 255, g: 0, b: 170, a: 1 });
      expect(parseRgba("#11223380").a).toBeCloseTo(128 / 255, 3);
      expect(parseRgba("rgba(10, 20, 30, 0.5)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
      expect(parseRgba("hsla(0, 100%, 50%, 0.25)")).toEqual({ r: 255, g: 0, b: 0, a: 0.25 });
      expect(parseRgba("not-a-color")).toBeNull();

      expect(formatRgba({ r: 255, g: 0, b: 170, a: 1 })).toBe("#ff00aa");
      expect(formatRgba({ r: 10, g: 20, b: 30, a: 0.5 })).toBe("rgba(10, 20, 30, 0.5)");
    });

    it("applies saturate (-1 grayscale), invertBrightness, rotateHue, contrast, brightness, and tint", () => {
      // Pure red desaturated (-1) becomes neutral mid-gray #808080
      expect(recolorString("#ff0000", { saturate: -1 })).toBe("#808080");
      // Pure red rotated 120deg becomes pure green
      expect(recolorString("#ff0000", { rotateHue: 120 })).toBe("#00ff00");
      // Black inverted becomes white, white becomes black
      expect(recolorString("#000000", { invertBrightness: true })).toBe("#ffffff");
      expect(recolorString("#ffffff", { invertBrightness: true })).toBe("#000000");
      // Brightness & tint
      expect(recolorString("#000000", { brightness: 0.5 })).toBe("#808080");
      expect(recolorString("#000000", { tint: { color: "#0000ff", amount: 0.5 } })).toBe("#000080");
      // Alpha preserved across recoloring
      expect(recolorString("rgba(255, 0, 0, 0.4)", { saturate: -1 })).toBe("rgba(128, 128, 128, 0.4)");
    });
  });

  describe("applyMapStyle", () => {
    it("returns the original style untouched when mapStyle is null or default identity", () => {
      expect(applyMapStyle(SAMPLE_STYLE, null, false)).toBe(SAMPLE_STYLE);
      expect(applyMapStyle(SAMPLE_STYLE, new MapStyleConfig("default"), false)).toBe(SAMPLE_STYLE);
    });

    it("applies gray and toner presets without mutating the source style", () => {
      const gray = applyMapStyle(SAMPLE_STYLE, new MapStyleConfig("gray"), false);
      expect(gray).not.toBe(SAMPLE_STYLE);
      // Original style is unmutated
      expect(SAMPLE_STYLE.layers[1].paint["fill-color"]).toBe("#b8daec");
      // Water became grayscale (R == G == B)
      const waterRgba = parseRgba(gray.layers[1].paint["fill-color"]);
      expect(waterRgba.r).toBe(waterRgba.g);
      expect(waterRgba.g).toBe(waterRgba.b);
      // Nested interpolate expression colors were recolored too
      const motorwayExpr = gray.layers[3].paint["line-color"];
      expect(Array.isArray(motorwayExpr)).toBe(true);
      const stopColor = parseRgba(motorwayExpr[4]);
      expect(stopColor.r).toBe(stopColor.g);
    });

    it("applies neon preset colors and uppercase symbol text styling", () => {
      const neon = applyMapStyle(SAMPLE_STYLE, new MapStyleConfig("neon"), false);
      expect(neon.layers[0].paint["background-color"]).not.toBe("#f5efe5");
      expect(neon.layers[4].layout["text-transform"]).toBe("uppercase");
      expect(neon.layers[4].layout["text-letter-spacing"]).toBe(0.12);
      expect(neon.layers[4].paint["text-halo-width"]).toBe(2);
    });

    it("applies custom colors, colors_dark, layers visibility/minzoom, and text overrides", () => {
      const cfg = new MapStyleConfig({
        colors: { water: "#112233", road_motorway: "#ff6600" },
        colors_dark: { water: "#001122" },
        layers: { building: false, poi: 16 },
        text: { transform: "lowercase", halo_width: 3 },
      });

      const light = applyMapStyle(SAMPLE_STYLE, cfg, false);
      expect(light.layers[1].paint["fill-color"]).toBe("#112233");
      expect(light.layers[2].layout.visibility).toBe("none");
      expect(light.layers[3].paint["line-color"][4]).toBe("#ff6600");
      expect(light.layers[3].paint["line-color"][6]).toBe("#ff6600");
      expect(light.layers[4].minzoom).toBe(16);
      expect(light.layers[4].layout["text-transform"]).toBe("lowercase");
      expect(light.layers[4].paint["text-halo-width"]).toBe(3);

      // Dark mode uses colors_dark instead of colors
      const dark = applyMapStyle(SAMPLE_STYLE, cfg, true);
      expect(dark.layers[1].paint["fill-color"]).toBe("#001122");
    });
  });
});
