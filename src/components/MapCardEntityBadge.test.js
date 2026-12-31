import { describe, expect, it, jest } from "@jest/globals";

jest.mock("lit", () => ({
  LitElement: class {},
  html: (strings, ...values) => strings.reduce((out, str, i) => out + str + (values[i] ?? ""), ""),
  css: () => "",
  nothing: "",
}));
jest.mock("lit/directives/class-map.js", () => ({
  classMap: (obj) => Object.entries(obj).filter(([, v]) => v).map(([k]) => k).join(" "),
}));
jest.mock("lit/directives/style-map.js", () => ({
  styleMap: (obj) => Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}:${v}`).join(";"),
}));

import MapCardEntityBadge from "./MapCardEntityBadge.js";

describe("MapCardEntityBadge", () => {
  const makeHass = (states = {}) => ({
    states,
    hassUrl: jest.fn((url) => `http://ha.local${url}`),
    formatEntityState: jest.fn((stateObj) => `${stateObj.state} ${stateObj.attributes?.unit_of_measurement ?? ""}`.trim()),
    formatEntityStateToParts: jest.fn((stateObj) => [
      { type: "value", value: stateObj.state },
      { type: "unit", value: stateObj.attributes?.unit_of_measurement ?? "" },
    ]),
    formatEntityAttributeValue: jest.fn((stateObj, attr) => String(stateObj.attributes?.[attr] ?? "")),
    formatEntityAttributeValueToParts: jest.fn((stateObj, attr) => [
      { type: "value", value: String(stateObj.attributes?.[attr] ?? "") },
      { type: "unit", value: "%" },
    ]),
  });

  const makeBadgeEl = ({ badge, hass, borderColor = "red", badgeSize = 24 }) => {
    const el = new MapCardEntityBadge();
    el.badge = badge;
    el.hass = hass;
    el.borderColor = borderColor;
    el.badgeSize = badgeSize;
    el.dispatchEvent = jest.fn();
    return el;
  };

  it("renders default state-badge when display is not set and state_color is false", () => {
    const hass = makeHass({
      "sensor.battery": { state: "80", attributes: { icon: "mdi:battery" } },
    });
    const el = makeBadgeEl({
      badge: { entity: "sensor.battery", display: null, state_color: false, color: "#00ff00" },
      hass,
    });

    const rendered = el.render();
    expect(rendered).toContain("badge colored");
    expect(rendered).toContain("<state-badge");
    expect(rendered).toContain("--color:#00ff00");
    expect(rendered).not.toContain('class="error"');
  });

  it("renders state-badge with state_color enabled without colored class", () => {
    const hass = makeHass({
      "binary_sensor.door": { state: "on", attributes: {} },
    });
    const el = makeBadgeEl({
      badge: { entity: "binary_sensor.door", display: null, state_color: true, color: "#00ff00" },
      hass,
    });

    const rendered = el.render();
    expect(rendered).not.toContain("colored");
    expect(rendered).not.toContain("--color:");
    expect(rendered).toContain("<state-badge");
  });

  it("renders icon display mode and falls back to entity icon or mdi:eye when entity has entity_picture", () => {
    const hass = makeHass({
      "person.alice": { state: "home", attributes: { entity_picture: "/local/alice.jpg" } },
      "person.bob": { state: "home", attributes: { entity_picture: "/local/bob.jpg", icon: "mdi:account" } },
    });

    const elAlice = makeBadgeEl({
      badge: { entity: "person.alice", display: "icon", state_color: false },
      hass,
    });
    expect(elAlice.render()).toContain("mdi:eye");

    const elBob = makeBadgeEl({
      badge: { entity: "person.bob", display: "icon", state_color: false },
      hass,
    });
    expect(elBob.render()).toContain("mdi:account");
  });

  it("renders label display mode", () => {
    const hass = makeHass();
    const el = makeBadgeEl({
      badge: { display: "label", label: "OK", color: "blue", hide_unit: true },
      hass,
    });

    const rendered = el.render();
    expect(rendered).toContain('part="badge"');
    expect(rendered).toContain("badge label colored");
    expect(rendered).toContain("OK");
  });

  it("renders state display mode with and without hide_unit", () => {
    const hass = makeHass({
      "sensor.temp": { state: "21.5", attributes: { unit_of_measurement: "°C" } },
    });

    const elNoUnit = makeBadgeEl({
      badge: { entity: "sensor.temp", display: "state", hide_unit: true },
      hass,
    });
    const renderedNoUnit = elNoUnit.render();
    expect(renderedNoUnit).toContain("21.5");
    expect(renderedNoUnit).not.toContain("°C");

    const elWithUnit = makeBadgeEl({
      badge: { entity: "sensor.temp", display: "state", hide_unit: false },
      hass,
    });
    expect(elWithUnit.render()).toContain("21.5 °C");
  });

  it("renders attribute display mode with hide_unit and with suffix", () => {
    const hass = makeHass({
      "device_tracker.phone": { state: "home", attributes: { battery: 75 } },
    });

    const elHideUnit = makeBadgeEl({
      badge: { entity: "device_tracker.phone", display: "attribute", attribute: "battery", hide_unit: true },
      hass,
    });
    expect(elHideUnit.render()).toContain("75");

    const elSuffix = makeBadgeEl({
      badge: { entity: "device_tracker.phone", display: "attribute", attribute: "battery", hide_unit: false, suffix: "%" },
      hass,
    });
    expect(elSuffix.render()).toContain("75 %");
  });

  it("renders image-only picture without entity and state-badge when entity exists", () => {
    const hass = makeHass({
      "person.alice": { state: "home", attributes: { entity_picture: "/local/alice.jpg" } },
    });

    const elImageOnly = makeBadgeEl({
      badge: { display: "picture", picture: "/local/custom.png" },
      hass,
    });
    const renderedImageOnly = elImageOnly.render();
    expect(renderedImageOnly).toContain("image-only");
    expect(hass.hassUrl).toHaveBeenCalledWith("/local/custom.png");
    expect(renderedImageOnly).toContain('background-image:url("http://ha.local/local/custom.png")');
    expect(renderedImageOnly).not.toContain("<state-badge");

    const elEntityPic = makeBadgeEl({
      badge: { entity: "person.alice", display: "picture", picture: "/local/override.png" },
      hass,
    });
    const renderedEntityPic = elEntityPic.render();
    expect(renderedEntityPic).toContain("<state-badge");
    expect(renderedEntityPic).toContain("/local/override.png");
  });

  it("renders error indicator when required entity, label, or attribute is missing", () => {
    const hass = makeHass({
      "sensor.known": { state: "10", attributes: {} },
    });

    const cases = [
      { display: null, entity: "sensor.missing" },
      { display: "label", label: "" },
      { display: "state", entity: "sensor.missing" },
      { display: "attribute", entity: "sensor.missing", attribute: "battery" },
      { display: "attribute", entity: "sensor.known", attribute: null },
    ];

    for (const badge of cases) {
      const el = makeBadgeEl({ badge, hass });
      expect(el.render()).toContain('class="error"');
    }
  });

  it("dispatches hass-more-info on _badgeTap when entity is configured and stops propagation", () => {
    const hass = makeHass({
      "sensor.battery": { state: "80", attributes: {} },
    });
    const el = makeBadgeEl({
      badge: { entity: "sensor.battery", display: "state", hide_unit: true },
      hass,
    });

    const ev = { stopPropagation: jest.fn() };
    el._badgeTap(ev);

    expect(ev.stopPropagation).toHaveBeenCalledTimes(1);
    expect(el.dispatchEvent).toHaveBeenCalledTimes(1);
    const dispatched = el.dispatchEvent.mock.calls[0][0];
    expect(dispatched.type).toBe("hass-more-info");
    expect(dispatched.bubbles).toBe(true);
    expect(dispatched.composed).toBe(true);
    expect(dispatched.detail).toEqual({ entityId: "sensor.battery" });
  });

  it("does not dispatch hass-more-info on _badgeTap when badge has no entity", () => {
    const el = makeBadgeEl({
      badge: { display: "label", label: "Hi" },
      hass: makeHass(),
    });

    const ev = { stopPropagation: jest.fn() };
    el._badgeTap(ev);
    expect(ev.stopPropagation).toHaveBeenCalledTimes(1);
    expect(el.dispatchEvent).not.toHaveBeenCalled();
  });
});
