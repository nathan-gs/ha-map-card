import HaLinkedEntityService from "./HaLinkedEntityService.js";
import { describe, expect, it, jest } from "@jest/globals";

jest.mock("../util/Logger.js");

describe("HaLinkedEntityService", () => {
  it("subscribes once per entity and dispatches numeric and string state changes", async () => {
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

    onMessage({ a: { "input_number.hours": { s: "12" } } });
    expect(cb1).toHaveBeenCalledWith(12);
    expect(cb2).toHaveBeenCalledWith(12);

    onMessage({ c: { "input_number.hours": { "+": { s: "2026-01-01" } } } });
    expect(cb1).toHaveBeenLastCalledWith("2026-01-01");

    service.disconnect();
    await Promise.resolve();
    expect(unsub).toHaveBeenCalledTimes(1);
    expect(service.connections).toEqual({});
    expect(service.listeners).toEqual({});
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
    expect(cb).toHaveBeenCalledWith(0);
  });
});
