import ColorGradient, { parseColor, rgbToHex } from "./ColorGradient.js";
import Logger from "./Logger.js";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("./Logger.js");

describe("ColorGradient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("parseColor and rgbToHex", () => {
    it("parses hex, rgb/rgba, hsl/hsla, and CSS named colors", () => {
      expect(parseColor("#f0a")).toEqual({ r: 255, g: 0, b: 170 });
      expect(parseColor("#123456")).toEqual({ r: 18, g: 52, b: 86 });
      expect(parseColor("#12345680")).toEqual({ r: 18, g: 52, b: 86 });
      expect(parseColor("rgb(10, 20, 30)")).toEqual({ r: 10, g: 20, b: 30 });
      expect(parseColor("rgba(10, 20, 30, 0.5)")).toEqual({ r: 10, g: 20, b: 30 });
      expect(parseColor("hsl(0, 100%, 50%)")).toEqual({ r: 255, g: 0, b: 0 });
      expect(parseColor("hsl(120, 100%, 50%)")).toEqual({ r: 0, g: 255, b: 0 });
      expect(parseColor("hsl(240, 100%, 50%)")).toEqual({ r: 0, g: 0, b: 255 });
      expect(parseColor("hsla(60, 100%, 50%, 0.8)")).toEqual({ r: 255, g: 255, b: 0 });
      expect(parseColor("Yellow")).toEqual({ r: 255, g: 255, b: 0 });
      expect(parseColor("  BLACK  ")).toEqual({ r: 0, g: 0, b: 0 });
      expect(parseColor("rebeccapurple")).toEqual({ r: 102, g: 51, b: 153 });
    });

    it("returns null for unparseable colors", () => {
      expect(parseColor("")).toBeNull();
      expect(parseColor(null)).toBeNull();
      expect(parseColor(123)).toBeNull();
      expect(parseColor("not-a-color")).toBeNull();
      expect(parseColor("#12")).toBeNull();
      expect(parseColor("#zzzzzz")).toBeNull();
      expect(parseColor("var(--primary-color)")).toBeNull();
    });

    it("formats RGB values to lowercase 6-digit hex with clamping", () => {
      expect(rgbToHex({ r: 0, g: 15, b: 255 })).toBe("#000fff");
      expect(rgbToHex({ r: -10, g: 127.6, b: 300 })).toBe("#0080ff");
    });
  });

  describe("fromConfig", () => {
    it("parses an array of colors as a relative gradient", () => {
      const grad = ColorGradient.fromConfig(["#0000ff", "#00ff00", "#ff0000"]);
      expect(grad).toBeInstanceOf(ColorGradient);
      expect(grad.mode).toBe("relative");
      expect(grad.evaluate(0)).toBe("#0000ff");
      expect(grad.evaluate(0.25)).toBe("#008080");
      expect(grad.evaluate(0.5)).toBe("#00ff00");
      expect(grad.evaluate(1)).toBe("#ff0000");
    });

    it("parses an object with mode: time_of_day and colors array", () => {
      const grad = ColorGradient.fromConfig({
        mode: "time_of_day",
        colors: ["yellow", "black"],
      });
      expect(grad.mode).toBe("time_of_day");
      expect(grad.evaluate(0)).toBe("#ffff00");
      expect(grad.evaluate(0.5)).toBe("#808000");
      expect(grad.evaluate(1)).toBe("#000000");
    });

    it("auto-detects time_of_day mode from HH:MM stop maps and clamps outside stop bounds", () => {
      const grad = ColorGradient.fromConfig({
        "06:00": "#ffff00",
        "18:00": "#000000",
      });
      expect(grad.mode).toBe("time_of_day");
      // 03:00 (0.125) is before 06:00 (0.25) -> clamped to #ffff00
      expect(grad.evaluate(3 / 24)).toBe("#ffff00");
      // 12:00 (0.5) is midpoint between 06:00 and 18:00 -> #808000
      expect(grad.evaluate(12 / 24)).toBe("#808000");
      // 21:00 (0.875) is after 18:00 (0.75) -> clamped to #000000
      expect(grad.evaluate(21 / 24)).toBe("#000000");
    });

    it("parses stops arrays and numeric stop maps", () => {
      const numericMap = ColorGradient.fromConfig({ 0: "blue", 1: "red" });
      expect(numericMap.mode).toBe("relative");
      expect(numericMap.evaluate(0.5)).toBe("#800080");

      const stopsArray = ColorGradient.fromConfig({
        stops: [
          { at: "00:00", color: "#000000" },
          { at: "12:00", color: "#ffffff" },
          { at: "24:00", color: "#000000" },
        ],
      });
      expect(stopsArray.mode).toBe("time_of_day");
      expect(stopsArray.evaluate(0)).toBe("#000000");
      expect(stopsArray.evaluate(0.5)).toBe("#ffffff");
      expect(stopsArray.evaluate(1)).toBe("#000000");
    });

    it("returns null and logs a warning for invalid or insufficient stops", () => {
      expect(ColorGradient.fromConfig(null)).toBeNull();
      expect(ColorGradient.fromConfig(undefined)).toBeNull();
      expect(ColorGradient.fromConfig(["red"])).toBeNull();
      expect(ColorGradient.fromConfig(["bad1", "bad2"])).toBeNull();
      expect(ColorGradient.fromConfig({ "25:00": "red", "12:00": "blue" })).toBeNull();
      expect(ColorGradient.fromConfig("red")).toBeNull();
      expect(Logger.warn).toHaveBeenCalled();
    });

    it("returns an existing ColorGradient instance untouched", () => {
      const grad = ColorGradient.fromConfig(["blue", "red"]);
      expect(ColorGradient.fromConfig(grad)).toBe(grad);
    });
  });

  describe("getColorForTimestamp", () => {
    it("interpolates by timestamp in relative mode and handles zero time span", () => {
      const grad = ColorGradient.fromConfig(["#0000ff", "#ff0000"]);
      const t0 = new Date("2026-06-15T08:00:00Z");
      const tMid = new Date("2026-06-15T10:00:00Z");
      const t1 = new Date("2026-06-15T12:00:00Z");

      expect(grad.getColorForTimestamp(t0, t0.getTime(), t1.getTime())).toBe("#0000ff");
      expect(grad.getColorForTimestamp(tMid, t0.getTime(), t1.getTime())).toBe("#800080");
      expect(grad.getColorForTimestamp(t1, t0.getTime(), t1.getTime())).toBe("#ff0000");
      // Identical min/max resolves to end color
      expect(grad.getColorForTimestamp(t0, t0.getTime(), t0.getTime())).toBe("#ff0000");
    });

    it("evaluates time_of_day using the provided IANA timeZone", () => {
      const grad = ColorGradient.fromConfig({
        "06:00": "#ffff00",
        "18:00": "#000000",
      });
      // 2026-06-15T16:00:00Z is 16:00 in UTC and 12:00 (EDT, UTC-4) in America/New_York
      const instant = new Date("2026-06-15T16:00:00Z");

      // At 12:00 in America/New_York -> exact midpoint between 06:00 and 18:00
      expect(grad.getColorForTimestamp(instant, 0, 1, "America/New_York")).toBe("#808000");
      // At 16:00 in UTC -> 10/12 of the way from #ffff00 to #000000 -> ~43 (#2b2b00)
      expect(grad.getColorForTimestamp(instant, 0, 1, "UTC")).toBe("#2b2b00");
      // Invalid timeZone falls back to local time without throwing
      expect(() => grad.getColorForTimestamp(instant, 0, 1, "Invalid/Zone")).not.toThrow();
    });
  });
});
