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
    expect(rendered).toContain("background-image: url(/local/avatar.jpg)");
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
});
