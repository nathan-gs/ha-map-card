import HaDateRangeService from "./HaDateRangeService.js";
import Logger from "../util/Logger.js";
import { describe, expect, it, jest, beforeEach, afterEach } from "@jest/globals";

jest.mock("../util/Logger.js");

describe("HaDateRangeService", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("subscribes to hass.connection._energy and notifies listeners", () => {
    let emit;
    const unsub = jest.fn();
    const hass = {
      connection: {
        _energy: {
          subscribe: jest.fn((cb) => { emit = cb; return unsub; }),
        },
      },
    };

    const service = new HaDateRangeService(hass);
    const listener = jest.fn();
    service.onDateRangeChange(listener);

    const range = { start: new Date(2026, 0, 1), end: new Date(2026, 0, 2) };
    emit(range);

    expect(listener).toHaveBeenCalledWith(range);

    service.disconnect();
    expect(unsub).toHaveBeenCalledTimes(1);
    expect(service.listeners).toEqual([]);
  });

  it("tells a listener that is added later the current range, unless it is removed", async () => {
    let emit;
    const hass = { connection: { _energy: { subscribe: (cb) => { emit = cb; return () => {}; } } } };
    const service = new HaDateRangeService(hass);
    const first = jest.fn();
    const removeFirst = service.onDateRangeChange(first);
    const range = { start: new Date(2026, 0, 1), end: new Date(2026, 0, 2) };
    emit(range);

    const late = jest.fn();
    const removed = jest.fn();
    service.onDateRangeChange(late);
    service.onDateRangeChange(removed)();
    expect(late).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(late.mock.calls).toEqual([[range]]);
    expect(removed).not.toHaveBeenCalled();

    removeFirst();
    emit({ ...range });
    expect(late).toHaveBeenCalledTimes(2);
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("prefers panel-specific _energy_<panelUrl> collection when present", () => {
    const generic = { subscribe: jest.fn() };
    const panelSpecific = { subscribe: jest.fn() };
    const hass = {
      panelUrl: "lovelace-map",
      connection: {
        _energy: generic,
        "_energy_lovelace-map": panelSpecific,
      },
    };

    new HaDateRangeService(hass);

    expect(panelSpecific.subscribe).toHaveBeenCalledTimes(1);
    expect(generic.subscribe).not.toHaveBeenCalled();
  });

  it("polls until collection appears and logs error on timeout", () => {
    const hass = { connection: {} };
    new HaDateRangeService(hass);

    jest.advanceTimersByTime(10200);

    expect(Logger.error).toHaveBeenCalledWith(expect.stringContaining("energy-date-selection"));
  });

  it("stops polling when disconnected before collection appears", () => {
    const subscribe = jest.fn();
    const hass = { connection: {} };
    const service = new HaDateRangeService(hass);

    service.disconnect();
    hass.connection._energy = { subscribe };
    jest.advanceTimersByTime(10200);

    expect(subscribe).not.toHaveBeenCalled();
    expect(Logger.error).not.toHaveBeenCalled();
  });
});
