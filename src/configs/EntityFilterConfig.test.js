import EntityFilterConfig, { hasWildcard, compileEntityPattern } from "./EntityFilterConfig.js";
import ColorGradient from "../util/ColorGradient.js";
import Logger from "../util/Logger.js";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("../util/Logger.js");

describe("EntityFilterConfig", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("hasWildcard", () => {
    it("detects *, ?, and /regex/ patterns", () => {
      expect(hasWildcard("person.*")).toBe(true);
      expect(hasWildcard("sensor.hft_*_ha_*_status")).toBe(true);
      expect(hasWildcard("zone.?ome")).toBe(true);
      expect(hasWildcard("/^person\\.(alice|bob)$/")).toBe(true);
    });

    it("returns false for literal entity IDs and invalid values", () => {
      expect(hasWildcard("person.alice")).toBe(false);
      expect(hasWildcard("zone.home")).toBe(false);
      expect(hasWildcard("/")).toBe(false);
      expect(hasWildcard("")).toBe(false);
      expect(hasWildcard(null)).toBe(false);
      expect(hasWildcard(undefined)).toBe(false);
      expect(hasWildcard(123)).toBe(false);
    });
  });

  describe("compileEntityPattern", () => {
    it("matches glob patterns with * and ? while escaping literal dots", () => {
      const persons = compileEntityPattern("person.*");
      expect(persons("person.alice")).toBe(true);
      expect(persons("person.no_track")).toBe(true);
      expect(persons("personXalice")).toBe(false);
      expect(persons("device_tracker.person.alice")).toBe(false);

      const elevators = compileEntityPattern("sensor.hft_*_ha_*_status");
      expect(elevators("sensor.hft_101_ha_2_status")).toBe(true);
      expect(elevators("sensor.hft_101_ha_2_temp")).toBe(false);

      const singleChar = compileEntityPattern("zone.?ome");
      expect(singleChar("zone.home")).toBe(true);
      expect(singleChar("zone.dome")).toBe(true);
      expect(singleChar("zone.chrome")).toBe(false);
    });

    it("matches exact entity IDs and /regex/ patterns", () => {
      const exact = compileEntityPattern("person.no_track");
      expect(exact("person.no_track")).toBe(true);
      expect(exact("person.no_track_2")).toBe(false);

      const regex = compileEntityPattern("/^person\\.(alice|bob)$/");
      expect(regex("person.alice")).toBe(true);
      expect(regex("person.bob")).toBe(true);
      expect(regex("person.charlie")).toBe(false);
    });

    it("handles invalid regex patterns gracefully without throwing", () => {
      const bad = compileEntityPattern("/[unclosed/");
      expect(bad("person.alice")).toBe(false);
      expect(Logger.warn).toHaveBeenCalled();

      expect(compileEntityPattern("")("person.alice")).toBe(false);
      expect(compileEntityPattern(null)("person.alice")).toBe(false);
    });
  });

  describe("EntityFilterConfig rules", () => {
    it("matches include rules in order, respects exclude rules, and supports option objects", () => {
      const cfg = new EntityFilterConfig(
        {
          include: [
            { entity: "sensor.hft_*_status", display: "icon", icon: "mdi:elevator", color: "green", size: 32 },
            { entity_id: "person.*", options: { display: "pill", color: "blue" } },
          ],
          exclude: [
            "person.no_track",
            "sensor.hft_test_*_status",
          ],
        },
        [
          { entity: "person.vip_*", color: "gold" },
        ]
      );

      expect(cfg.hasRules).toBe(true);
      // Wildcard entity rule from entities: comes before filter.include
      expect(cfg.matchRuleIndex("person.vip_alice")).toBe(0);
      expect(cfg.matchRuleIndex("sensor.hft_42_status")).toBe(1);
      expect(cfg.matchRuleIndex("person.bob")).toBe(2);
      // Exclusions block matches across both wildcard entities and filter.include
      expect(cfg.matchRuleIndex("person.no_track")).toBe(-1);
      expect(cfg.matchRuleIndex("sensor.hft_test_1_status")).toBe(-1);
      expect(cfg.matchRuleIndex("zone.home")).toBe(-1);

      const elevatorCfg = cfg.toEntityConfig(1, "sensor.hft_42_status", { historyStart: null, historyEnd: "now" });
      expect(elevatorCfg.id).toBe("sensor.hft_42_status");
      expect(elevatorCfg.display).toBe("icon");
      expect(elevatorCfg.icon).toBe("mdi:elevator");
      expect(elevatorCfg.color).toBe("green");
      expect(elevatorCfg.size).toBe(32);

      const bobCfg = cfg.toEntityConfig(2, "person.bob", { historyStart: null, historyEnd: "now" });
      expect(bobCfg.display).toBe("pill");
      expect(bobCfg.color).toBe("blue");
    });

    it("takes over the card's color gradient, unless the rule has its own", () => {
      const cfg = new EntityFilterConfig({
        include: ["person.*", { entity: "sensor.*", history_color_gradient: ["blue", "white"] }],
      });
      const defaults = { historyColorGradient: ["yellow", "red"] };
      const person = cfg.toEntityConfig(0, "person.bob", defaults).historyColorGradient;
      const sensor = cfg.toEntityConfig(1, "sensor.lift", defaults).historyColorGradient;
      expect(person).toEqual(ColorGradient.fromConfig(["yellow", "red"]));
      expect(sensor).toEqual(ColorGradient.fromConfig(["blue", "white"]));
    });

    it("ignores invalid/empty filter entries safely", () => {
      const cfg = new EntityFilterConfig({
        include: ["", null, { color: "red" }, "person.*"],
        exclude: [null, { entity: "person.excluded" }],
      });
      expect(cfg.include).toHaveLength(1);
      expect(cfg.exclude).toHaveLength(1);
      expect(cfg.matchRuleIndex("person.alice")).toBe(0);
      expect(cfg.matchRuleIndex("person.excluded")).toBe(-1);
      expect(Logger.warn).toHaveBeenCalled();
    });

    it("reports hasRules = false when empty", () => {
      expect(new EntityFilterConfig().hasRules).toBe(false);
      expect(new EntityFilterConfig({ exclude: ["person.no_track"] }).hasRules).toBe(false);
    });
  });
});
