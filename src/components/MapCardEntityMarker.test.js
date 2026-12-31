import { describe, expect, it, jest } from "@jest/globals";

jest.mock("lit", () => ({
  LitElement: class {},
  html: (strings, ...values) => strings.reduce((out, str, i) => out + str + (values[i] ?? ""), ""),
  css: () => "",
  nothing: "",
}));
jest.mock("lit/directives/style-map.js", () => ({
  styleMap: (obj) => Object.entries(obj).map(([k, v]) => `${k}:${v}`).join(";"),
}));
jest.mock("./MapCardEntityBadge", () => ({}));

import MapCardEntityMarker, { shouldOverlayPictureLabel } from "./MapCardEntityMarker.js";

describe("shouldOverlayPictureLabel", () => {
  it("does not overlay auto-generated initials on a picture", () => {
    expect(shouldOverlayPictureLabel("", "", "")).toBe(false);
    expect(shouldOverlayPictureLabel(undefined, undefined, undefined)).toBe(false);
  });

  it("overlays an explicit label on a picture", () => {
    expect(shouldOverlayPictureLabel("", "", "Dad")).toBe(true);
  });

  it("overlays prefix or suffix on a picture", () => {
    expect(shouldOverlayPictureLabel("~", "", "")).toBe(true);
    expect(shouldOverlayPictureLabel("", "km", "")).toBe(true);
  });

  it("ignores a whitespace-only label", () => {
    expect(shouldOverlayPictureLabel("", "", "   ")).toBe(false);
  });
});

describe("MapCardEntityMarker pill rendering (#229)", () => {
  it("renders entity picture inside the pill when picture is set", () => {
    const marker = new MapCardEntityMarker();
    marker.placeIcon = "mdi:home";
    marker.picture = "/local/avatar.jpg";
    marker.title = "AL";
    marker.color = "red";
    marker.size = 48;
    marker.callout = "false";

    const rendered = marker.render();

    expect(rendered).toContain("pill-picture");
    expect(rendered).toContain('background-image: url("/local/avatar.jpg")');
    expect(rendered).not.toContain("pill-initials");
  });

  it("falls back to initials inside the pill when no picture is set", () => {
    const marker = new MapCardEntityMarker();
    marker.placeIcon = "mdi:home";
    marker.picture = "";
    marker.title = "AL";
    marker.color = "red";
    marker.size = 48;
    marker.callout = "false";

    const rendered = marker.render();

    expect(rendered).toContain("pill-initials");
    expect(rendered).toContain("AL");
    expect(rendered).not.toContain("pill-picture");
  });

  it("applies CSS rotation transform to the marker when rotation is set (#209)", () => {
    const marker = new MapCardEntityMarker();
    marker.icon = "mdi:robot-mower";
    marker.color = "green";
    marker.size = 48;
    marker.rotation = 135;

    const rendered = marker.render();

    expect(rendered).toContain("transform:rotate(135deg)");
  });

  it("renders callout SVG leader line when placeIcon and callout='true'", () => {
    const marker = new MapCardEntityMarker();
    marker.placeIcon = "mdi:briefcase";
    marker.title = "AL";
    marker.color = "blue";
    marker.size = 48;
    marker.callout = "true";

    const rendered = marker.render();

    expect(rendered).toContain("pill-leader");
    expect(rendered).toContain("<line");
    expect(rendered).toContain("<circle");
  });

  it("renders picture with and without label overlay, prefix/suffix, and badge", () => {
    const marker = new MapCardEntityMarker();
    marker.picture = "/local/car.png";
    marker.title = "Car";
    marker.label = "My Car";
    marker.prefix = "~";
    marker.suffix = "km";
    marker.size = 48;
    marker.color = "red";
    marker.badge = { display: "label", label: "!" };

    const rendered = marker.render();
    expect(rendered).toContain("picture-label");
    expect(rendered).toContain("My Car".slice(0, 0) + "Car");
    expect(rendered).toContain("map-card-entity-badge");

    marker.label = "";
    marker.prefix = "";
    marker.suffix = "";
    marker.badge = null;
    const noOverlay = marker.render();
    expect(noOverlay).not.toContain("picture-label");
    expect(noOverlay).not.toContain("map-card-entity-badge");
  });

  it("renders plain title or prefix/suffix when neither picture nor icon is set", () => {
    const marker = new MapCardEntityMarker();
    marker.title = "AL";
    marker.size = 48;
    expect(marker._inner()).toBe("AL");

    marker.prefix = ">";
    marker.suffix = "m";
    const withAffixes = marker._inner();
    expect(withAffixes).toContain("prefix");
    expect(withAffixes).toContain("suffix");
  });

  it("dispatches hass-action on _badgeTap when entityId is set", () => {
    const marker = new MapCardEntityMarker();
    marker.entityId = "person.alice";
    marker.tapAction = { action: "more-info" };
    marker.dispatchEvent = jest.fn();

    const ev = { stopPropagation: jest.fn() };
    marker._badgeTap(ev);

    expect(ev.stopPropagation).toHaveBeenCalledTimes(1);
    expect(marker.dispatchEvent).toHaveBeenCalledTimes(1);
    const dispatched = marker.dispatchEvent.mock.calls[0][0];
    expect(dispatched.type).toBe("hass-action");
    expect(dispatched.detail).toEqual({
      config: { entity: "person.alice", tap_action: { action: "more-info" } },
      action: "tap",
    });
  });

  it("exposes CSS ::part() hooks for marker, picture, label, icon, place-icon, and badge", () => {
    const picMarker = new MapCardEntityMarker();
    picMarker.picture = "/local/avatar.png";
    picMarker.label = "Alice";
    picMarker.title = "Alice";
    picMarker.size = 48;
    picMarker.badge = { display: "label", label: "!" };
    const picHtml = picMarker.render();
    expect(picHtml).toContain('part="marker"');
    expect(picHtml).toContain('part="picture"');
    expect(picHtml).toContain('part="label"');
    expect(picHtml).toContain('exportparts="badge"');

    const iconMarker = new MapCardEntityMarker();
    iconMarker.icon = "mdi:car";
    iconMarker.size = 48;
    const iconHtml = iconMarker.render();
    expect(iconHtml).toContain('part="marker"');
    expect(iconHtml).toContain('part="icon"');

    const pillMarker = new MapCardEntityMarker();
    pillMarker.placeIcon = "mdi:home";
    pillMarker.picture = "/local/avatar.png";
    pillMarker.size = 48;
    pillMarker.callout = "false";
    const pillHtml = pillMarker.render();
    expect(pillHtml).toContain('part="marker"');
    expect(pillHtml).toContain('part="place-icon"');
    expect(pillHtml).toContain('part="picture"');
  });
});
