import L from "leaflet";

// Styling from GeoJSON feature properties per simplestyle-spec 1.1
// (https://github.com/mapbox/simplestyle-spec), extended by
// `marker-icon` and `marker-rotation`.

const MARKER_SIZES = { small: 20, medium: 28, large: 36 };

/** Properties that describe styling and are not shown in tooltips. */
export const STYLE_PROPERTIES = new Set([
  "stroke", "stroke-width", "stroke-opacity", "fill", "fill-opacity",
  "marker-color", "marker-size", "marker-icon", "marker-rotation",
]);

/**
 * Leaflet style for a feature: its own style wins over the `defaults` from the card config.
 * @param {object} feature
 * @param {object} defaults
 * @returns {object} Leaflet style options
 */
export function featureStyle(feature, defaults) {
  const p = feature?.properties ?? {};
  const own = feature?.geometry?.type?.endsWith("Point")
    ? { color: p["marker-color"], fillColor: p["marker-color"] }
    : {
      color: p["stroke"],
      weight: p["stroke-width"],
      opacity: p["stroke-opacity"],
      fillColor: p["fill"] ?? p["stroke"],
      fillOpacity: p["fill-opacity"],
    };
  return { ...defaults, ...Object.fromEntries(Object.entries(own).filter(([, value]) => value != null)) };
}

/**
 * A Home Assistant icon when the feature sets `marker-icon`, a circle otherwise.
 * @param {object} feature
 * @param {L.LatLng} latlng
 * @param {object} style from featureStyle
 * @returns {L.Layer}
 */
export function pointToLayer(feature, latlng, style) {
  const p = feature?.properties ?? {};
  const size = MARKER_SIZES[p["marker-size"]] ?? MARKER_SIZES.medium;
  if (!p["marker-icon"]) {
    return L.circleMarker(latlng, { ...style, radius: Math.round(size / 4.5) });
  }
  const icon = document.createElement("ha-icon");
  icon.setAttribute("icon", p["marker-icon"]);
  icon.style.setProperty("--mdc-icon-size", `${size}px`);
  icon.style.color = style.color;
  icon.style.opacity = style.opacity ?? 1;
  icon.style.display = "block";
  icon.style.transform = `rotate(${p["marker-rotation"] ?? 0}deg)`;
  return L.marker(latlng, {
    icon: L.divIcon({ html: icon, className: "", iconSize: [size, size], tooltipAnchor: [0, -size / 2] }),
  });
}

/**
 * Options for L.geoJSON that style each feature.
 * @param {object} defaults
 * @returns {{style: Function, pointToLayer: Function}}
 */
export function styleOptions(defaults) {
  const style = (feature) => featureStyle(feature, defaults);
  return {
    style,
    pointToLayer: (feature, latlng) => pointToLayer(feature, latlng, style(feature)),
  };
}
