import {
  extractStatesEntities,
  hasTemplate,
  isSimpleTemplate,
  isStatesOnlyTemplate,
  resolveSimpleTemplate,
  subscribeRenderTemplate,
} from "./TemplateResolver.js";
import Logger from "./Logger.js";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("./Logger.js");

describe("TemplateResolver", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("hasTemplate", () => {
    it("detects Jinja expression and statement delimiters", () => {
      expect(hasTemplate("{{ states('sensor.ikona') }}")).toBe(true);
      expect(hasTemplate("{% if true %}mdi:check{% endif %}")).toBe(true);
      expect(hasTemplate("/local/{{ states('sensor.pic') }}.png")).toBe(true);
    });

    it("returns false for static strings and non-strings", () => {
      expect(hasTemplate("mdi:car")).toBe(false);
      expect(hasTemplate("/local/avatar.png")).toBe(false);
      expect(hasTemplate("")).toBe(false);
      expect(hasTemplate(null)).toBe(false);
      expect(hasTemplate(undefined)).toBe(false);
      expect(hasTemplate(42)).toBe(false);
    });
  });

  describe("isSimpleTemplate", () => {
    it("accepts simple states() and state_attr() templates", () => {
      expect(isSimpleTemplate("{{ states('sensor.ikona') }}")).toBe(true);
      expect(isSimpleTemplate('{{ states("sensor.ikona") }}')).toBe(true);
      expect(isSimpleTemplate("{{states('sensor.ikona')}}")).toBe(true);
      expect(isSimpleTemplate("/local/icons/{{ states('sensor.mode') }}.png")).toBe(true);
      expect(isSimpleTemplate("{{ state_attr('person.alice', 'entity_picture') }}")).toBe(true);
      expect(isSimpleTemplate("{{ states('sensor.a') }}/{{ state_attr('sensor.b', 'c') }}")).toBe(true);
    });

    it("rejects full Jinja2 templates with control blocks, filters, or other functions", () => {
      expect(isSimpleTemplate("{% if is_state('sensor.x', 'on') %}mdi:a{% else %}mdi:b{% endif %}")).toBe(false);
      expect(isSimpleTemplate("{{ states('sensor.x') | lower }}")).toBe(false);
      expect(isSimpleTemplate("{{ is_state('sensor.x', 'on') }}")).toBe(false);
      expect(isSimpleTemplate("mdi:car")).toBe(false);
    });
  });

  describe("isStatesOnlyTemplate and extractStatesEntities", () => {
    it("distinguishes states()-only templates from state_attr() and full Jinja2 templates", () => {
      expect(isStatesOnlyTemplate("https://tile.example/{{ states('sensor.a') }}/{z}/{x}/{y}.png")).toBe(true);
      expect(isStatesOnlyTemplate("{{ states('sensor.a') }}/{{ states('sensor.b') }}")).toBe(true);
      expect(isStatesOnlyTemplate("{{ state_attr('sensor.a', 'url') }}")).toBe(false);
      expect(isStatesOnlyTemplate("{{ states('sensor.a') | lower }}")).toBe(false);
      expect(isStatesOnlyTemplate("https://tile.example/{z}/{x}/{y}.png")).toBe(false);
    });

    it("extracts entity IDs referenced by states()", () => {
      expect(extractStatesEntities("https://a/{{ states('sensor.one') }}/{{ states(\"sensor.two\") }}")).toEqual([
        "sensor.one",
        "sensor.two",
      ]);
      expect(extractStatesEntities("https://a/static")).toEqual([]);
      expect(extractStatesEntities(null)).toEqual([]);
    });
  });

  describe("resolveSimpleTemplate", () => {
    const hass = {
      states: {
        "sensor.ikona": { state: "mdi:bike", attributes: { variant: "dark", level: 3 } },
        "person.alice": { state: "home", attributes: { entity_picture: "/local/alice.jpg" } },
      },
    };

    it("resolves states() and state_attr() expressions and trims outer whitespace", () => {
      expect(resolveSimpleTemplate(" {{ states('sensor.ikona') }} ", hass)).toBe("mdi:bike");
      expect(resolveSimpleTemplate('{{ states("sensor.ikona") }}', hass)).toBe("mdi:bike");
      expect(resolveSimpleTemplate("/local/{{ state_attr('sensor.ikona', 'variant') }}_{{ state_attr('sensor.ikona', 'level') }}.png", hass))
        .toBe("/local/dark_3.png");
      expect(resolveSimpleTemplate("{{ state_attr('person.alice', 'entity_picture') }}", hass))
        .toBe("/local/alice.jpg");
    });

    it("resolves missing entities or attributes to empty string without throwing", () => {
      expect(resolveSimpleTemplate("{{ states('sensor.missing') }}", hass)).toBe("");
      expect(resolveSimpleTemplate("{{ state_attr('sensor.ikona', 'missing') }}", hass)).toBe("");
      expect(resolveSimpleTemplate("{{ states('sensor.ikona') }}", null)).toBe("");
      expect(resolveSimpleTemplate(null, hass)).toBe("");
    });
  });

  describe("subscribeRenderTemplate", () => {
    it("subscribes via render_template, delivers trimmed updates, and unsubscribes", async () => {
      let callback;
      const unsubSpy = jest.fn();
      const hass = {
        connection: {
          subscribeMessage: jest.fn((cb) => {
            callback = cb;
            return Promise.resolve(unsubSpy);
          }),
        },
      };

      const onResult = jest.fn();
      const cancel = subscribeRenderTemplate(
        hass,
        "{% if is_state('sensor.x', 'on') %}mdi:check{% else %}mdi:close{% endif %}",
        onResult,
        { entity: "sensor.x" }
      );

      expect(hass.connection.subscribeMessage).toHaveBeenCalledWith(expect.any(Function), {
        type: "render_template",
        template: "{% if is_state('sensor.x', 'on') %}mdi:check{% else %}mdi:close{% endif %}",
        variables: { entity: "sensor.x" },
      });

      await Promise.resolve();
      callback({ result: "  mdi:check \n" });
      expect(onResult).toHaveBeenCalledWith("mdi:check");

      callback({ result: null });
      expect(onResult).toHaveBeenLastCalledWith("");

      callback({ unrelated: true });
      expect(onResult).toHaveBeenCalledTimes(2);

      cancel();
      expect(unsubSpy).toHaveBeenCalledTimes(1);

      // Late messages after cancel are ignored
      callback({ result: "mdi:late" });
      expect(onResult).toHaveBeenCalledTimes(2);
    });

    it("unsubscribes immediately if cancelled before subscribeMessage resolves", async () => {
      let resolveSub;
      const unsubSpy = jest.fn();
      const hass = {
        connection: {
          subscribeMessage: jest.fn(() => new Promise((r) => { resolveSub = r; })),
        },
      };

      const cancel = subscribeRenderTemplate(hass, "{{ 1 + 1 }}", jest.fn());
      cancel();
      resolveSub(unsubSpy);
      await Promise.resolve();
      await Promise.resolve();

      expect(unsubSpy).toHaveBeenCalledTimes(1);
    });

    it("logs a warning instead of unhandled rejection when subscribeMessage rejects", async () => {
      const hass = {
        connection: {
          subscribeMessage: jest.fn().mockRejectedValue(new Error("template syntax error")),
        },
      };

      subscribeRenderTemplate(hass, "{{ bad", jest.fn());
      await Promise.resolve();
      await Promise.resolve();

      expect(Logger.warn).toHaveBeenCalled();
    });

    it("returns a safe no-op when hass.connection.subscribeMessage is missing", () => {
      const cancel = subscribeRenderTemplate({}, "{{ 1 + 1 }}", jest.fn());
      expect(typeof cancel).toBe("function");
      expect(() => cancel()).not.toThrow();
    });
  });
});
