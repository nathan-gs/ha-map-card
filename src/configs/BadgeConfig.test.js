import BadgeConfig from "./BadgeConfig.js";
import { describe, expect, it, jest } from "@jest/globals";

jest.mock("../util/Logger.js");

describe("BadgeConfig", () => {
  it("parses valid badge options and defaults", () => {
    const cfg = new BadgeConfig({
      entity: "sensor.battery",
      display: "state",
      color: "red",
      background_color: "black",
      state_color: true,
      hide_unit: false,
    });
    expect(cfg.entity).toBe("sensor.battery");
    expect(cfg.display).toBe("state");
    expect(cfg.color).toBe("red");
    expect(cfg.background_color).toBe("black");
    expect(cfg.state_color).toBe(true);
    expect(cfg.hide_unit).toBe(false);
  });

  it("ignores unsupported display modes and mode-specific fields", () => {
    const cfg = new BadgeConfig({
      entity: "sensor.temp",
      display: "invalid",
      label: "ignored",
      attribute: "ignored",
      suffix: "ignored",
    });
    expect(cfg.display).toBeNull();
    expect(cfg.label).toBeNull();
    expect(cfg.attribute).toBeNull();
    expect(cfg.suffix).toBeNull();
    expect(cfg.state_color).toBe(false);
    expect(cfg.hide_unit).toBe(true);
  });

  it("keeps attribute and suffix only when display is attribute", () => {
    const cfg = new BadgeConfig({
      entity: "climate.home",
      display: "attribute",
      attribute: "current_temperature",
      suffix: "°C",
    });
    expect(cfg.attribute).toBe("current_temperature");
    expect(cfg.suffix).toBe("°C");
  });
});
