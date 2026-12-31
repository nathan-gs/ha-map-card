import HaLinkedEntityService from "./HaLinkedEntityService.js";
import { describe, expect, it, jest } from "@jest/globals";

jest.mock("../util/Logger.js");

describe("HaLinkedEntityService", () => {
  it("subscribes once per entity and passes on states as Home Assistant sends them", async () => {
    let onMessage;
    const unsub = jest.fn();
    const hass = {
      connection: {
        subscribeMessage: jest.fn((cb) => {
          onMessage = cb;
          return Promise.resolve(unsub);
        }),
      },
    };

    const service = new HaLinkedEntityService(hass);
    const cb1 = jest.fn();
    const cb2 = jest.fn();
    service.onStateChange("input_number.hours", cb1);
    service.onStateChange("input_number.hours", cb2);

    expect(hass.connection.subscribeMessage).toHaveBeenCalledTimes(1);

    onMessage({ a: { "input_number.hours": { s: "12.5" } } });
    expect(cb1).toHaveBeenCalledWith("12.5");
    expect(cb2).toHaveBeenCalledWith("12.5");

    onMessage({ c: { "input_number.hours": { "+": { s: "2026-01-01" } } } });
    expect(cb1).toHaveBeenLastCalledWith("2026-01-01");

    service.disconnect();
    await Promise.resolve();
    expect(unsub).toHaveBeenCalledTimes(1);
    expect(service.connections).toEqual({});
    expect(service.listeners).toEqual({});
  });

  it("tells a listener that is added later the current state, unless it is removed", async () => {
    let onMessage;
    const hass = {
      connection: {
        subscribeMessage: jest.fn((cb) => {
          onMessage = cb;
          return Promise.resolve(() => {});
        }),
      },
    };
    const service = new HaLinkedEntityService(hass);
    const first = jest.fn();
    const removeFirst = service.onStateChange("input_select.range", first);
    onMessage({ a: { "input_select.range": { s: "today" } } });
    expect(first).toHaveBeenCalledTimes(1);

    const late = jest.fn();
    const removed = jest.fn();
    service.onStateChange("input_select.range", late);
    service.onStateChange("input_select.range", removed)();
    expect(late).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(late.mock.calls).toEqual([["today"]]);
    expect(removed).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledTimes(1);

    removeFirst();
    onMessage({ c: { "input_select.range": { "+": { s: "week" } } } });
    expect(late).toHaveBeenLastCalledWith("week");
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("ignores partial change messages without '+' or state without crashing", () => {
    let onMessage;
    const hass = {
      connection: {
        subscribeMessage: jest.fn((cb) => {
          onMessage = cb;
          return Promise.resolve(() => {});
        }),
      },
    };
    const service = new HaLinkedEntityService(hass);
    const cb = jest.fn();
    service.onStateChange("sensor.test", cb);

    expect(() => onMessage({ c: { "sensor.test": { "-": ["attr"] } } })).not.toThrow();
    expect(() => onMessage({ c: { "sensor.other": { "+": { s: "1" } } } })).not.toThrow();
    expect(() => onMessage({ a: {} })).not.toThrow();
    expect(cb).not.toHaveBeenCalled();

    onMessage({ c: { "sensor.test": { "+": { s: "0" } } } });
    expect(cb).toHaveBeenCalledWith("0");

    onMessage({ c: { "sensor.test": { "+": { s: "0930" } } } });
    expect(cb).toHaveBeenLastCalledWith("0930");
  });
});
