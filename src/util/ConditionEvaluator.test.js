import {
  checkCondition,
  checkConditionsMet,
  extractScreenMediaQueries,
} from "./ConditionEvaluator.js";
import Logger from "./Logger.js";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("./Logger.js");

describe("ConditionEvaluator", () => {
  const hass = {
    user: { id: "user-admin" },
    config: { time_zone: "UTC" },
    states: {
      "person.alice": { state: "home", attributes: { battery_level: 85, source: "gps" } },
      "person.bob": { state: "not_home", attributes: { battery_level: 15, source: "gps" } },
      "input_boolean.show_work": { state: "on", attributes: {} },
      "input_number.min_battery": { state: "20", attributes: {} },
      "sensor.bad_num": { state: "unknown", attributes: {} },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("state conditions", () => {
    it("defaults entity to the evaluated entityId and supports state / state_not (string or array)", () => {
      expect(checkCondition({ condition: "state", state: "home" }, hass, "person.alice")).toBe(true);
      expect(checkCondition({ condition: "state", state: "home" }, hass, "person.bob")).toBe(false);
      expect(checkCondition({ condition: "state", state_not: "home" }, hass, "person.bob")).toBe(true);
      expect(checkCondition({ condition: "state", state_not: ["home", "work"] }, hass, "person.alice")).toBe(false);
      expect(checkCondition({ condition: "state", state: ["home", "work"] }, hass, "person.alice")).toBe(true);
    });

    it("supports explicit entity / entity_id, legacy syntax, attributes, and missing entities", () => {
      expect(checkCondition({ entity: "input_boolean.show_work", state: "on" }, hass, "person.alice")).toBe(true);
      expect(checkCondition({ condition: "state", entity_id: "input_boolean.show_work", state: "off" }, hass, "person.alice")).toBe(false);
      expect(checkCondition({ condition: "state", attribute: "source", state: "gps" }, hass, "person.alice")).toBe(true);
      expect(checkCondition({ condition: "state", state: "home" }, hass, "person.missing")).toBe(false);
      expect(checkCondition({ condition: "state", state_not: "home" }, hass, "person.missing")).toBe(true);
    });
  });

  describe("numeric_state conditions", () => {
    it("evaluates above/below on state or attribute, including entity ID thresholds", () => {
      expect(checkCondition({ condition: "numeric_state", attribute: "battery_level", above: 50 }, hass, "person.alice")).toBe(true);
      expect(checkCondition({ condition: "numeric_state", attribute: "battery_level", below: 20 }, hass, "person.bob")).toBe(true);
      expect(checkCondition({ condition: "numeric_state", attribute: "battery_level", above: 10, below: 50 }, hass, "person.bob")).toBe(true);
      expect(checkCondition({ condition: "numeric_state", attribute: "battery_level", below: "input_number.min_battery" }, hass, "person.bob")).toBe(true);
      expect(checkCondition({ condition: "numeric_state", attribute: "battery_level", below: "input_number.min_battery" }, hass, "person.alice")).toBe(false);
      expect(checkCondition({ condition: "numeric_state", above: 0 }, hass, "sensor.bad_num")).toBe(false);
      expect(checkCondition({ condition: "numeric_state" }, hass, "person.alice")).toBe(false);
    });
  });

  describe("user and screen conditions", () => {
    it("evaluates user IDs against hass.user.id", () => {
      expect(checkCondition({ condition: "user", users: ["user-admin", "user-2"] }, hass, "person.alice")).toBe(true);
      expect(checkCondition({ condition: "user", users: ["other"] }, hass, "person.alice")).toBe(false);
      expect(checkCondition({ condition: "user", users: ["user-admin"] }, {}, "person.alice")).toBe(false);
    });

    it("evaluates screen media queries via window.matchMedia", () => {
      const origMatchMedia = window.matchMedia;
      window.matchMedia = jest.fn((q) => ({ matches: q === "(min-width: 800px)" }));
      try {
        expect(checkCondition({ condition: "screen", media_query: "(min-width: 800px)" }, hass, "person.alice")).toBe(true);
        expect(checkCondition({ condition: "screen", media_query: "(max-width: 500px)" }, hass, "person.alice")).toBe(false);
        expect(checkCondition({ condition: "screen", media_query: "" }, hass, "person.alice")).toBe(false);
      } finally {
        window.matchMedia = origMatchMedia;
      }
    });
  });

  describe("time conditions", () => {
    it("evaluates daytime ranges, overnight ranges, weekdays, and IANA time zones", () => {
      // Monday 2026-06-15 10:30:00 UTC (06:30:00 EDT in America/New_York)
      const monday1030Utc = new Date("2026-06-15T10:30:00Z");

      expect(checkCondition({ condition: "time", after: "09:00", before: "12:00", weekdays: ["mon", "tue"] }, hass, "person.alice", monday1030Utc)).toBe(true);
      expect(checkCondition({ condition: "time", after: "09:00", before: "12:00", weekdays: ["fri"] }, hass, "person.alice", monday1030Utc)).toBe(false);

      // Overnight range: 22:00 -> 06:00
      const night2300 = new Date("2026-06-15T23:00:00Z");
      const morning0500 = new Date("2026-06-15T05:00:00Z");
      expect(checkCondition({ condition: "time", after: "22:00", before: "06:00" }, hass, "person.alice", night2300)).toBe(true);
      expect(checkCondition({ condition: "time", after: "22:00", before: "06:00" }, hass, "person.alice", morning0500)).toBe(true);
      expect(checkCondition({ condition: "time", after: "22:00", before: "06:00" }, hass, "person.alice", monday1030Utc)).toBe(false);

      // Time zone aware: 10:30 UTC is 06:30 in America/New_York
      const nyHass = { ...hass, config: { time_zone: "America/New_York" } };
      expect(checkCondition({ condition: "time", after: "06:00", before: "07:00" }, nyHass, "person.alice", monday1030Utc)).toBe(true);
      expect(checkCondition({ condition: "time", after: "10:00", before: "11:00" }, nyHass, "person.alice", monday1030Utc)).toBe(false);
    });
  });

  describe("logical conditions and checkConditionsMet", () => {
    it("evaluates and, or, not groups and propagates entityId", () => {
      const orCond = {
        condition: "or",
        conditions: [
          { condition: "state", state: "not_home" },
          { condition: "numeric_state", attribute: "battery_level", below: 20 },
        ],
      };
      expect(checkCondition(orCond, hass, "person.bob")).toBe(true);
      expect(checkCondition(orCond, hass, "person.alice")).toBe(false);

      const notCond = {
        condition: "not",
        conditions: [{ condition: "state", state: "home" }],
      };
      expect(checkCondition(notCond, hass, "person.bob")).toBe(true);
      expect(checkCondition(notCond, hass, "person.alice")).toBe(false);

      const andCond = {
        condition: "and",
        conditions: [
          { condition: "state", state: "home" },
          { condition: "state", entity: "input_boolean.show_work", state: "on" },
        ],
      };
      expect(checkConditionsMet([andCond], hass, "person.alice")).toBe(true);
      expect(checkConditionsMet([], hass, "person.alice")).toBe(true);
      expect(checkConditionsMet(null, hass, "person.alice")).toBe(true);
    });

    it("warns and returns true for unknown condition types", () => {
      expect(checkCondition({ condition: "future_type" }, hass, "person.alice")).toBe(true);
      expect(Logger.warn).toHaveBeenCalled();
    });

    it("extracts nested screen media queries", () => {
      const queries = extractScreenMediaQueries([
        { condition: "screen", media_query: "(min-width: 768px)" },
        {
          condition: "or",
          conditions: [
            { condition: "screen", media_query: "(max-width: 600px)" },
            { condition: "screen", media_query: "(min-width: 768px)" },
          ],
        },
      ]);
      expect(queries).toEqual(["(min-width: 768px)", "(max-width: 600px)"]);
    });
  });
});
