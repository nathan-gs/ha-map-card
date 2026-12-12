import Logger from "./Logger.js";
import { afterEach, describe, expect, it, jest } from "@jest/globals";

describe("Logger", () => {
  afterEach(() => {
    Logger._debugEnabled = false;
    jest.restoreAllMocks();
  });

  it("suppresses debug logs until enableDebug() is called", () => {
    const debugSpy = jest.spyOn(console, "debug").mockImplementation(() => {});

    expect(Logger.isDebugEnabled()).toBe(false);
    Logger.debug("ignored");
    expect(debugSpy).not.toHaveBeenCalled();

    Logger.enableDebug();
    expect(Logger.isDebugEnabled()).toBe(true);
    expect(debugSpy).toHaveBeenCalledWith("[HaMapCard] Debug enabled.");

    Logger.debug("single message");
    expect(debugSpy).toHaveBeenCalledWith("[HaMapCard] single message");

    Logger.debug("multi", { a: 1 });
    expect(debugSpy).toHaveBeenCalledWith("multi", { a: 1 });
  });

  it("forwards error, warn, and info to console", () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});

    Logger.error("err", 1);
    Logger.warn("wrn", 2);
    Logger.info("inf", 3);

    expect(errorSpy).toHaveBeenCalledWith("err", 1);
    expect(warnSpy).toHaveBeenCalledWith("wrn", 2);
    expect(infoSpy).toHaveBeenCalledWith("inf", 3);
  });
});
