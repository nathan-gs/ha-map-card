/**
 * Zero-dependency MapLibre GL Style Specification transformer implementing
 * Home Assistant's `map_style` presets (`default`, `colorful`, `natural`,
 * `muted`, `gray`, `toner`, `neon`) and custom `colors`, `colors_dark`,
 * `recolor`, `layers`, and `text` adjustments.
 */

const NEON_COLORS_DARK = {
  background: "#07021a",
  land: "#07021a",
  water: "#13215e",
  labelWater: "#00e5ff",
  glacier: "#1b2a6b",
  natureWood: "#0d1f2e",
  natureGrass: "#101a33",
  naturePark: "#12203a",
  natureLeisure: "#111a30",
  natureAgriculture: "#0d1528",
  natureWetland: "#0e2440",
  natureSand: "#1a1230",
  natureRock: "#140c28",
  areaResidential: "#0c0524",
  areaCommercial: "#140430",
  areaIndustrial: "#10062a",
  building: "#160a33",
  buildingBg: "#8a2be2",
  roadStreet: "#00e5ff",
  roadStreetBg: "#062b52",
  roadSecondary: "#8f7bff",
  roadSecondaryBg: "#241058",
  roadTrunk: "#ff6ec7",
  roadTrunkBg: "#4a0f38",
  roadMotorway: "#ff2d95",
  roadMotorwayBg: "#5c0033",
  transitRail: "#7b2cff",
  transitSubway: "#b14cff",
  transitCycle: "#00ffa3",
  transitFoot: "#2e2a55",
  boundary: "#39ff14",
  boundaryDisputed: "#1f7a0d",
  label: "#ff9ad5",
  labelHalo: "rgba(7,2,26,0.9)",
  labelSymbol: "#ff9ad5",
  labelPoi: "#00e5ff",
  labelShield: "#12002a",
  labelHousenumber: "rgba(0,229,255,0.35)",
};

const PRESETS = {
  default: {},
  colorful: {
    recolor: { saturate: 0.35, contrast: 1.05 },
  },
  natural: {
    colors: {
      land: "#f2efe4",
      water: "#9ccae0",
      natureWood: "#b7d9a0",
      naturePark: "#c4e0ae",
      natureGrass: "#d7e8c6",
      natureAgriculture: "#e5ebd4",
      roadMotorway: "#e8b878",
      roadTrunk: "#f2cf96",
    },
    colorsDark: {
      land: "#18211b",
      water: "#1c3a4f",
      natureWood: "#1f422b",
      naturePark: "#234a30",
      natureGrass: "#1c3825",
      natureAgriculture: "#1d2f22",
    },
    recolor: { saturate: 0.1 },
  },
  muted: {
    recolor: { saturate: -0.45, contrast: 0.92 },
  },
  gray: {
    recolor: { saturate: -1 },
  },
  toner: {
    recolor: { saturate: -1, contrast: 1.55 },
  },
  neon: {
    colorsDark: NEON_COLORS_DARK,
    recolor: { saturate: 0.35, contrast: 1.15 },
    text: {
      transform: "uppercase",
      letterSpacing: 0.12,
      haloWidth: 2,
      haloBlur: 0,
    },
  },
};

// Map semantic HA/VersaTiles color keys to matching MapLibre layer ID / source-layer patterns.
const COLOR_KEY_MATCHERS = [
  { key: "background", test: (l) => l.type === "background" || l.id === "background", prop: "background-color" },
  { key: "labelWater", test: (l) => l.type === "symbol" && /water|ocean|sea|river|lake/i.test(l.id), prop: "text-color" },
  { key: "water", test: (l) => l.type !== "symbol" && /water|ocean|sea|river|lake|canal/i.test(`${l.id} ${l["source-layer"] ?? ""}`) },
  { key: "glacier", test: (l) => l.type !== "symbol" && /glacier|ice|snow/i.test(l.id) },
  { key: "natureWood", test: (l) => l.type !== "symbol" && /wood|forest/i.test(l.id) },
  { key: "naturePark", test: (l) => l.type !== "symbol" && /park|reserve|garden/i.test(l.id) },
  { key: "natureGrass", test: (l) => l.type !== "symbol" && /grass|meadow|heath/i.test(l.id) },
  { key: "natureLeisure", test: (l) => l.type !== "symbol" && /leisure|recreation/i.test(l.id) },
  { key: "natureAgriculture", test: (l) => l.type !== "symbol" && /agri|farm|farmland|orchard/i.test(l.id) },
  { key: "natureWetland", test: (l) => l.type !== "symbol" && /wetland|marsh|swamp/i.test(l.id) },
  { key: "natureSand", test: (l) => l.type !== "symbol" && /sand|beach|dune/i.test(l.id) },
  { key: "natureRock", test: (l) => l.type !== "symbol" && /rock|bare/i.test(l.id) },
  { key: "areaResidential", test: (l) => l.type !== "symbol" && /residential/i.test(l.id) },
  { key: "areaCommercial", test: (l) => l.type !== "symbol" && /commercial|retail/i.test(l.id) },
  { key: "areaIndustrial", test: (l) => l.type !== "symbol" && /industrial/i.test(l.id) },
  { key: "areaWaste", test: (l) => l.type !== "symbol" && /waste|landfill|quarry/i.test(l.id) },
  { key: "areaBurial", test: (l) => l.type !== "symbol" && /cemetery|burial/i.test(l.id) },
  { key: "siteParking", test: (l) => l.type !== "symbol" && /parking/i.test(l.id) },
  { key: "siteSports", test: (l) => l.type !== "symbol" && /sport|pitch|stadium/i.test(l.id) },
  { key: "land", test: (l) => (l.type === "fill" || l.type === "background") && /(^|[-_])land($|[-_])|background/i.test(l.id) },
  { key: "buildingBg", test: (l) => l.type !== "symbol" && /building.*(outline|casing|bg|stroke)/i.test(l.id) },
  { key: "building", test: (l) => l.type !== "symbol" && /building/i.test(`${l.id} ${l["source-layer"] ?? ""}`) },
  { key: "roadMotorwayBg", test: (l) => l.type === "line" && /motorway.*(casing|bg|outline)/i.test(l.id) },
  { key: "roadMotorway", test: (l) => l.type === "line" && /motorway/i.test(l.id) },
  { key: "roadTrunkBg", test: (l) => l.type === "line" && /(trunk|primary).*(casing|bg|outline)/i.test(l.id) },
  { key: "roadTrunk", test: (l) => l.type === "line" && /(trunk|primary)/i.test(l.id) },
  { key: "roadSecondaryBg", test: (l) => l.type === "line" && /(secondary|tertiary).*(casing|bg|outline)/i.test(l.id) },
  { key: "roadSecondary", test: (l) => l.type === "line" && /(secondary|tertiary)/i.test(l.id) },
  { key: "roadStreetBg", test: (l) => l.type === "line" && /(street|road|highway|service).*(casing|bg|outline)/i.test(l.id) },
  { key: "roadStreet", test: (l) => l.type === "line" && /(street|road|highway|service|residential|living)/i.test(l.id) },
  { key: "transitSubway", test: (l) => l.type === "line" && /subway|metro|tram/i.test(l.id) },
  { key: "transitRail", test: (l) => l.type === "line" && /rail|train/i.test(l.id) },
  { key: "transitCycle", test: (l) => l.type === "line" && /cycle|bike/i.test(l.id) },
  { key: "transitFoot", test: (l) => l.type === "line" && /foot|path|pedestrian|steps/i.test(l.id) },
  { key: "boundaryDisputed", test: (l) => l.type === "line" && /boundary.*disputed|disputed.*boundary/i.test(l.id) },
  { key: "boundary", test: (l) => l.type === "line" && /boundary|border|admin/i.test(`${l.id} ${l["source-layer"] ?? ""}`) },
  { key: "labelHalo", test: (l) => l.type === "symbol", prop: "text-halo-color" },
  { key: "labelHousenumber", test: (l) => l.type === "symbol" && /house|addr/i.test(l.id), prop: "text-color" },
  { key: "labelPoi", test: (l) => l.type === "symbol" && /poi|amenity/i.test(`${l.id} ${l["source-layer"] ?? ""}`), prop: "text-color" },
  { key: "labelShield", test: (l) => l.type === "symbol" && /shield|ref/i.test(l.id), prop: "text-color" },
  { key: "labelSymbol", test: (l) => l.type === "symbol", prop: "icon-color" },
  { key: "label", test: (l) => l.type === "symbol", prop: "text-color" },
];

const LAYER_GROUP_PATTERNS = {
  water: /water|ocean|sea|river|lake|canal/i,
  land: /land|earth|background/i,
  nature: /wood|forest|park|grass|meadow|leisure|agri|farm|wetland|sand|rock|glacier|nature/i,
  building: /building/i,
  buildings: /building/i,
  road: /road|street|highway|motorway|trunk|primary|secondary|tertiary|bridge|tunnel/i,
  roads: /road|street|highway|motorway|trunk|primary|secondary|tertiary|bridge|tunnel/i,
  transit: /rail|train|subway|metro|tram|transit|ferry|aeroway/i,
  boundary: /boundary|border|admin/i,
  boundaries: /boundary|border|admin/i,
  label: /label|place|name|shield|text/i,
  labels: /label|place|name|shield|text/i,
  poi: /poi|amenity|shop/i,
  pois: /poi|amenity|shop/i,
  housenumber: /house|addr/i,
  housenumbers: /house|addr/i,
};

/**
 * Clamp `v` to `[min, max]`.
 * @param {number} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

/**
 * Parse `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()`.
 * @param {*} value
 * @returns {{ r: number, g: number, b: number, a: number }|null}
 */
export function parseRgba(value) {
  if (typeof value !== "string") {
    return null;
  }
  const s = value.trim().toLowerCase();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b) && !Number.isNaN(a)) {
        return { r, g, b, a };
      }
    } else if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b) && !Number.isNaN(a)) {
        return { r, g, b, a };
      }
    }
    return null;
  }

  const rgbMatch = s.match(/^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+)(%?))?\s*\)$/);
  if (rgbMatch) {
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      a = Number(rgbMatch[4]);
      if (rgbMatch[5] === "%") a /= 100;
    }
    return {
      r: clamp(Number(rgbMatch[1]), 0, 255),
      g: clamp(Number(rgbMatch[2]), 0, 255),
      b: clamp(Number(rgbMatch[3]), 0, 255),
      a: clamp(a, 0, 1),
    };
  }

  const hslMatch = s.match(/^hsla?\(\s*(-?[0-9.]+)(?:deg)?\s*[,\s]\s*([0-9.]+)%\s*[,\s]\s*([0-9.]+)%(?:\s*[,/]\s*([0-9.]+)(%?))?\s*\)$/);
  if (hslMatch) {
    const rgb = hslToRgb(Number(hslMatch[1]), Number(hslMatch[2]) / 100, Number(hslMatch[3]) / 100);
    let a = 1;
    if (hslMatch[4] !== undefined) {
      a = Number(hslMatch[4]);
      if (hslMatch[5] === "%") a /= 100;
    }
    return { ...rgb, a: clamp(a, 0, 1) };
  }

  return null;
}

/**
 * Format RGBA object back to `#rrggbb` or `rgba(r, g, b, a)`.
 * @param {{ r: number, g: number, b: number, a: number }} rgba
 * @returns {string}
 */
export function formatRgba({ r, g, b, a }) {
  const rr = Math.round(clamp(r, 0, 255));
  const gg = Math.round(clamp(g, 0, 255));
  const bb = Math.round(clamp(b, 0, 255));
  const aa = clamp(a, 0, 1);
  if (aa >= 0.999) {
    const h = (n) => n.toString(16).padStart(2, "0");
    return `#${h(rr)}${h(gg)}${h(bb)}`;
  }
  return `rgba(${rr}, ${gg}, ${bb}, ${Number(aa.toFixed(3))})`;
}

/**
 * Convert RGB (0..255) to HSL (`h` in 0..360, `s` and `l` in 0..1).
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {{ h: number, s: number, l: number }}
 */
function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) * 60;
  } else {
    h = ((rn - gn) / d + 4) * 60;
  }
  return { h, s, l };
}

/**
 * Convert HSL (`h` in 0..360, `s` and `l` in 0..1) to RGB (0..255).
 * @param {number} h
 * @param {number} s
 * @param {number} l
 * @returns {{ r: number, g: number, b: number }}
 */
function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: (r1 + m) * 255,
    g: (g1 + m) * 255,
    b: (b1 + m) * 255,
  };
}

/**
 * Apply recolor transforms (`invertBrightness`, `rotateHue`, `saturate`, `gamma`,
 * `contrast`, `brightness`, `tint`, `blend`) to a CSS color string.
 * @param {string} colorStr
 * @param {object} recolor
 * @returns {string}
 */
export function recolorString(colorStr, recolor) {
  const rgba = parseRgba(colorStr);
  if (!rgba) {
    return colorStr;
  }

  let { r, g, b } = rgba;
  const { a } = rgba;

  if (recolor.invertBrightness || recolor.rotateHue || recolor.saturate !== undefined) {
    let { h, s, l } = rgbToHsl(r, g, b);
    if (recolor.invertBrightness) {
      l = 1 - l;
    }
    if (typeof recolor.rotateHue === "number" && Number.isFinite(recolor.rotateHue)) {
      h = (h + recolor.rotateHue) % 360;
    }
    if (typeof recolor.saturate === "number" && Number.isFinite(recolor.saturate)) {
      s = clamp(s * (1 + recolor.saturate), 0, 1);
    }
    ({ r, g, b } = hslToRgb(h, s, l));
  }

  if (typeof recolor.gamma === "number" && Number.isFinite(recolor.gamma) && recolor.gamma > 0 && recolor.gamma !== 1) {
    const inv = 1 / recolor.gamma;
    r = Math.pow(clamp(r / 255, 0, 1), inv) * 255;
    g = Math.pow(clamp(g / 255, 0, 1), inv) * 255;
    b = Math.pow(clamp(b / 255, 0, 1), inv) * 255;
  }

  if (typeof recolor.contrast === "number" && Number.isFinite(recolor.contrast) && recolor.contrast !== 1) {
    r = ((r / 255 - 0.5) * recolor.contrast + 0.5) * 255;
    g = ((g / 255 - 0.5) * recolor.contrast + 0.5) * 255;
    b = ((b / 255 - 0.5) * recolor.contrast + 0.5) * 255;
  }

  if (typeof recolor.brightness === "number" && Number.isFinite(recolor.brightness) && recolor.brightness !== 0) {
    const delta = recolor.brightness * 255;
    r += delta;
    g += delta;
    b += delta;
  }

  const mixWith = (mixCfg) => {
    if (!mixCfg || typeof mixCfg !== "object") return;
    const target = parseRgba(mixCfg.color);
    const amount = Number(mixCfg.amount);
    if (!target || !Number.isFinite(amount)) return;
    const t = clamp(amount, 0, 1);
    r = r + (target.r - r) * t;
    g = g + (target.g - g) * t;
    b = b + (target.b - b) * t;
  };

  mixWith(recolor.tint);
  mixWith(recolor.blend);

  return formatRgba({ r, g, b, a });
}

/**
 * Recursively walk a MapLibre paint property value (string, stops object, or
 * expression array) and map every color string through `fn`.
 * @param {*} value
 * @param {(color: string) => string} fn
 * @returns {*}
 */
function mapPaintColors(value, fn) {
  if (typeof value === "string") {
    return parseRgba(value) ? fn(value) : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => mapPaintColors(item, fn));
  }
  if (value && typeof value === "object" && Array.isArray(value.stops)) {
    return {
      ...value,
      stops: value.stops.map(([stop, col]) => [stop, mapPaintColors(col, fn)]),
    };
  }
  return value;
}

/**
 * Get the primary color paint property name for a MapLibre layer.
 * @param {object} layer
 * @returns {string|null}
 */
function primaryColorProp(layer) {
  switch (layer.type) {
    case "background":
      return "background-color";
    case "fill":
    case "fill-extrusion":
      return "fill-color";
    case "line":
      return "line-color";
    case "circle":
      return "circle-color";
    case "symbol":
      return "text-color";
    default:
      return null;
  }
}

/**
 * Apply semantic `colors`, whole-style `recolor`, `layers`, and `text`
 * transformations onto a cloned MapLibre GL style specification.
 * @param {object} styleSpec
 * @param {import("../configs/MapStyleConfig.js").default|null|undefined} mapStyleConfig
 * @param {boolean} darkMode
 * @returns {object}
 */
export function applyMapStyle(styleSpec, mapStyleConfig, darkMode = false) {
  if (!styleSpec || !mapStyleConfig || mapStyleConfig.isIdentity) {
    return styleSpec;
  }

  const style = JSON.parse(JSON.stringify(styleSpec));
  if (!Array.isArray(style.layers)) {
    return style;
  }

  const preset = PRESETS[mapStyleConfig.base] ?? {};
  const effectiveDark = mapStyleConfig.base === "neon" ? true : Boolean(darkMode);
  const presetColors = effectiveDark ? preset.colorsDark : preset.colors;
  const userColors = (effectiveDark && mapStyleConfig.colorsDark)
    ? mapStyleConfig.colorsDark
    : mapStyleConfig.colors;

  const mergedColors = (presetColors || userColors)
    ? { ...(presetColors ?? {}), ...(userColors ?? {}) }
    : null;

  const mergedRecolor = (preset.recolor || mapStyleConfig.recolor)
    ? { ...(preset.recolor ?? {}), ...(mapStyleConfig.recolor ?? {}) }
    : null;

  const mergedText = (preset.text || mapStyleConfig.text)
    ? { ...(preset.text ?? {}), ...(mapStyleConfig.text ?? {}) }
    : null;

  const layerRules = mapStyleConfig.layers;

  for (const layer of style.layers) {
    if (!layer || typeof layer !== "object") continue;

    // 1. Layer visibility / minzoom overrides
    if (layerRules) {
      const targetText = `${layer.id ?? ""} ${layer["source-layer"] ?? ""}`;
      for (const [groupKey, ruleVal] of Object.entries(layerRules)) {
        const pattern = LAYER_GROUP_PATTERNS[groupKey.toLowerCase()];
        const matches = layer.id === groupKey || (pattern && pattern.test(targetText));
        if (!matches) continue;
        if (typeof ruleVal === "boolean") {
          layer.layout = { ...(layer.layout ?? {}), visibility: ruleVal ? "visible" : "none" };
        } else if (typeof ruleVal === "number" && Number.isFinite(ruleVal)) {
          layer.minzoom = ruleVal;
        }
      }
    }

    // 2. Semantic per-feature color overrides
    if (mergedColors) {
      for (const matcher of COLOR_KEY_MATCHERS) {
        const overrideColor = mergedColors[matcher.key];
        if (!overrideColor || !matcher.test(layer)) continue;
        const prop = matcher.prop ?? primaryColorProp(layer);
        if (!prop) continue;
        layer.paint = layer.paint ?? {};
        if (layer.paint[prop] !== undefined) {
          layer.paint[prop] = mapPaintColors(layer.paint[prop], () => overrideColor);
        } else if (prop === "background-color" || prop === "text-halo-color") {
          layer.paint[prop] = overrideColor;
        }
        // Only apply the most specific matcher per paint property
        if (!matcher.prop) {
          break;
        }
      }
    }

    // 3. Whole-style color recoloring across all paint color properties
    if (mergedRecolor && layer.paint) {
      for (const [prop, val] of Object.entries(layer.paint)) {
        if (prop.endsWith("-color")) {
          layer.paint[prop] = mapPaintColors(val, (c) => recolorString(c, mergedRecolor));
        }
      }
    }

    // 4. Text styling overrides on symbol layers
    if (mergedText && layer.type === "symbol") {
      if (typeof mergedText.transform === "string") {
        layer.layout = { ...(layer.layout ?? {}), "text-transform": mergedText.transform };
      }
      if (typeof mergedText.letterSpacing === "number" && Number.isFinite(mergedText.letterSpacing)) {
        layer.layout = { ...(layer.layout ?? {}), "text-letter-spacing": mergedText.letterSpacing };
      }
      if (typeof mergedText.haloWidth === "number" && Number.isFinite(mergedText.haloWidth)) {
        layer.paint = { ...(layer.paint ?? {}), "text-halo-width": mergedText.haloWidth };
      }
      if (typeof mergedText.haloBlur === "number" && Number.isFinite(mergedText.haloBlur)) {
        layer.paint = { ...(layer.paint ?? {}), "text-halo-blur": mergedText.haloBlur };
      }
    }
  }

  return style;
}
