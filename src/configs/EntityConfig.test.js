import EntityConfig from "./EntityConfig";
import { describe, expect, it } from "@jest/globals";

describe("EntityConfig", () => {

  const defaults = {
    historyStart: null,
    historyEnd: null
  };

  describe("pillCalloutMinZoom", () => {
    it("defaults to 15", () => {
      const entityConfig = new EntityConfig({ entity: "device_tracker.mom" }, defaults);
      expect(entityConfig.pillCalloutMinZoom).toBe(15);
    });

    it("can be overridden via pill_callout_min_zoom", () => {
      const entityConfig = new EntityConfig({ entity: "device_tracker.mom", pill_callout_min_zoom: 12 }, defaults);
      expect(entityConfig.pillCalloutMinZoom).toBe(12);
    });
  });

  describe("_generateRandomColor", () => {
    it("should generate a random color", () => {
      const entityConfig = new EntityConfig("sensor.random_entity", defaults);
      
      const color = entityConfig._generateRandomColor();

      expect(color).toMatch(/^hsl\(\s*(\d{1,3})\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%\s*\)$/);
      expect(color).toBe('hsl(297, 95%, 35%)');
      expect(entityConfig.color).toBe(color);
      
    });

    it("should return a color if defined", () => {
      const entityConfig = new EntityConfig({
        id: "sensor.random_entity",
        color: "red"
       }, defaults);

      expect(entityConfig.color).toBe("red");

    });
  });

  describe("parseAction", () => {
    it("parses more-info, none, navigate, url, and call-service actions", () => {
      const make = (tap_action) => new EntityConfig({ entity: "person.a", tap_action }, defaults).tapAction;

      expect(make({ action: "more-info" })).toEqual({ action: "more-info" });
      expect(make({ action: "none" })).toEqual({ action: "none" });
      expect(make({ action: "navigate", navigation_path: "/lovelace/0" })).toEqual({
        action: "navigate",
        navigation_path: "/lovelace/0",
      });
      expect(make({ action: "url", url_path: "https://example.com" })).toEqual({
        action: "url",
        url_path: "https://example.com",
      });
      expect(make({ action: "call-service", service: "light.turn_on", data: { entity_id: "light.a" } })).toEqual({
        action: "call-service",
        service: "light.turn_on",
        data: { entity_id: "light.a" },
      });
    });

    it("accepts the other actions of Home Assistant", () => {
      const make = (tap_action) => new EntityConfig({ entity: "person.a", tap_action }, defaults).tapAction;

      expect(make({ action: "toggle" })).toEqual({ action: "toggle" });
      expect(make({ action: "assist", start_listening: true })).toEqual({ action: "assist", start_listening: true });
      expect(make({ action: "fire-dom-event", browser_mod: { service: "browser_mod.popup" } }))
        .toEqual({ action: "fire-dom-event", browser_mod: { service: "browser_mod.popup" } });
      expect(make({ action: "perform-action", perform_action: "light.turn_on", target: { entity_id: "light.a" } }))
        .toEqual({ action: "perform-action", perform_action: "light.turn_on", target: { entity_id: "light.a" } });
    });

    it("passes on all options of an action", () => {
      const tap_action = {
        action: "call-service",
        service: "light.turn_on",
        target: { area_id: "kitchen" },
        confirmation: { text: "Sure?" },
      };
      expect(new EntityConfig({ entity: "person.a", tap_action }, defaults).tapAction).toEqual(tap_action);
    });

    it("throws on missing required action properties or unknown action", () => {
      const make = (tap_action) => () => new EntityConfig({ entity: "person.a", tap_action }, defaults);

      expect(make({ action: "navigate" })).toThrow("'navigation_path' is required");
      expect(make({ action: "url" })).toThrow("'url_path' is required");
      expect(make({ action: "call-service" })).toThrow("'service' is required");
      expect(make({ action: "perform-action" })).toThrow("'perform_action' is required");
      expect(make({ action: "bogus" })).toThrow('Unknown tap action "bogus"');
      expect(make({ navigation_path: "/lovelace/0" })).toThrow('Unknown tap action "undefined"');
    });

    it("falls back to more-info when tap_action is null", () => {
      const cfg = new EntityConfig({ entity: "person.a", tap_action: null }, defaults);
      expect(cfg.tapAction).toEqual({ action: "more-info" });
    });
  });

  describe("zIndexOffset and history entity configs", () => {
    it("preserves z_index_offset: 0 instead of defaulting to 1", () => {
      const cfg = new EntityConfig({ entity: "person.a", z_index_offset: 0 }, defaults);
      expect(cfg.zIndexOffset).toBe(0);
    });

    it("parses history_start and history_end entity configs", () => {
      const cfg = new EntityConfig({
        entity: "person.a",
        history_start: { entity: "input_number.hours", suffix: "hours ago" },
        history_end: { entity: "input_datetime.end", suffix: "" },
      }, defaults);
      expect(cfg.historyStartEntity).toBe("input_number.hours");
      expect(cfg.historyStartEntitySuffix).toBe("hours ago");
      expect(cfg.historyEndEntity).toBe("input_datetime.end");
      expect(cfg.hasHistory).toBe(true);
    });

    it("parses entity-level history_color_gradient and inherits map-level default (#166)", () => {
      const inherited = new EntityConfig(
        { entity: "person.a" },
        { ...defaults, historyColorGradient: ["#0000ff", "#ff0000"] }
      );
      expect(inherited.historyColorGradient).not.toBeNull();
      expect(inherited.historyColorGradient.mode).toBe("relative");
      expect(inherited.historyColorGradient.evaluate(0)).toBe("#0000ff");

      const overridden = new EntityConfig(
        { entity: "person.a", history_color_gradient: { "06:00": "yellow", "18:00": "black" } },
        { ...defaults, historyColorGradient: ["#0000ff", "#ff0000"] }
      );
      expect(overridden.historyColorGradient.mode).toBe("time_of_day");
      expect(overridden.historyColorGradient.evaluate(0.5)).toBe("#808000");

      const unset = new EntityConfig({ entity: "person.a" }, defaults);
      expect(unset.historyColorGradient).toBeNull();
    });

    it("parses entity-level conditions array or single object", () => {
      const none = new EntityConfig({ entity: "person.a" }, defaults);
      expect(none.conditions).toEqual([]);

      const arr = new EntityConfig({
        entity: "person.a",
        conditions: [{ condition: "state", state_not: "home" }],
      }, defaults);
      expect(arr.conditions).toHaveLength(1);

      const single = new EntityConfig({
        entity: "person.a",
        conditions: { condition: "state", state: "not_home" },
      }, defaults);
      expect(single.conditions).toEqual([{ condition: "state", state: "not_home" }]);
    });
  });
});