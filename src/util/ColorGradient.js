import Logger from "./Logger.js";

const NAMED_COLORS = {
  aliceblue: "#f0f8ff", antiquewhite: "#faebd7", aqua: "#00ffff", aquamarine: "#7fffd4",
  azure: "#f0ffff", beige: "#f5f5dc", bisque: "#ffe4c4", black: "#000000",
  blanchedalmond: "#ffebcd", blue: "#0000ff", blueviolet: "#8a2be2", brown: "#a52a2a",
  burlywood: "#deb887", cadetblue: "#5f9ea0", chartreuse: "#7fff00", chocolate: "#d2691e",
  coral: "#ff7f50", cornflowerblue: "#6495ed", cornsilk: "#fff8dc", crimson: "#dc143c",
  cyan: "#00ffff", darkblue: "#00008b", darkcyan: "#008b8b", darkgoldenrod: "#b8860b",
  darkgray: "#a9a9a9", darkgreen: "#006400", darkgrey: "#a9a9a9", darkkhaki: "#bdb76b",
  darkmagenta: "#8b008b", darkolivegreen: "#556b2f", darkorange: "#ff8c00", darkorchid: "#9932cc",
  darkred: "#8b0000", darksalmon: "#e9967a", darkseagreen: "#8fbc8f", darkslateblue: "#483d8b",
  darkslategray: "#2f4f4f", darkslategrey: "#2f4f4f", darkturquoise: "#00ced1", darkviolet: "#9400d3",
  deeppink: "#ff1493", deepskyblue: "#00bfff", dimgray: "#696969", dimgrey: "#696969",
  dodgerblue: "#1e90ff", firebrick: "#b22222", floralwhite: "#fffaf0", forestgreen: "#228b22",
  fuchsia: "#ff00ff", gainsboro: "#dcdcdc", ghostwhite: "#f8f8ff", gold: "#ffd700",
  goldenrod: "#daa520", gray: "#808080", green: "#008000", greenyellow: "#adff2f",
  grey: "#808080", honeydew: "#f0fff0", hotpink: "#ff69b4", indianred: "#cd5c5c",
  indigo: "#4b0082", ivory: "#fffff0", khaki: "#f0e68c", lavender: "#e6e6fa",
  lavenderblush: "#fff0f5", lawngreen: "#7cfc00", lemonchiffon: "#fffacd", lightblue: "#add8e6",
  lightcoral: "#f08080", lightcyan: "#e0ffff", lightgoldenrodyellow: "#fafad2", lightgray: "#d3d3d3",
  lightgreen: "#90ee90", lightgrey: "#d3d3d3", lightpink: "#ffb6c1", lightsalmon: "#ffa07a",
  lightseagreen: "#20b2aa", lightskyblue: "#87cefa", lightslategray: "#778899", lightslategrey: "#778899",
  lightsteelblue: "#b0c4de", lightyellow: "#ffffe0", lime: "#00ff00", limegreen: "#32cd32",
  linen: "#faf0e6", magenta: "#ff00ff", maroon: "#800000", mediumaquamarine: "#66cdaa",
  mediumblue: "#0000cd", mediumorchid: "#ba55d3", mediumpurple: "#9370db", mediumseagreen: "#3cb371",
  mediumslateblue: "#7b68ee", mediumspringgreen: "#00fa9a", mediumturquoise: "#48d1cc", mediumvioletred: "#c71585",
  midnightblue: "#191970", mintcream: "#f5fffa", mistyrose: "#ffe4e1", moccasin: "#ffe4b5",
  navajowhite: "#ffdead", navy: "#000080", oldlace: "#fdf5e6", olive: "#808000",
  olivedrab: "#6b8e23", orange: "#ffa500", orangered: "#ff4500", orchid: "#da70d6",
  palegoldenrod: "#eee8aa", palegreen: "#98fb98", paleturquoise: "#afeeee", palevioletred: "#db7093",
  papayawhip: "#ffefd5", peachpuff: "#ffdab9", peru: "#cd853f", pink: "#ffc0cb",
  plum: "#dda0dd", powderblue: "#b0e0e6", purple: "#800080", rebeccapurple: "#663399",
  red: "#ff0000", rosybrown: "#bc8f8f", royalblue: "#4169e1", saddlebrown: "#8b4513",
  salmon: "#fa8072", sandybrown: "#f4a460", seagreen: "#2e8b57", seashell: "#fff5ee",
  sienna: "#a0522d", silver: "#c0c0c0", skyblue: "#87ceeb", slateblue: "#6a5acd",
  slategray: "#708090", slategrey: "#708090", snow: "#fffafa", springgreen: "#00ff7f",
  steelblue: "#4682b4", tan: "#d2b48c", teal: "#008080", thistle: "#d8bfd8",
  tomato: "#ff6347", turquoise: "#40e0d0", violet: "#ee82ee", wheat: "#f5deb3",
  white: "#ffffff", whitesmoke: "#f5f5f5", yellow: "#ffff00", yellowgreen: "#9acd32",
};

const TIME_KEY_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const SECONDS_PER_DAY = 86400;

/**
 * Clamp a number to `[min, max]`.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Convert HSL (h in 0..360, s/l in 0..100) to `{ r, g, b }` in 0..255.
 * @param {number} h
 * @param {number} s
 * @param {number} l
 * @returns {{ r: number, g: number, b: number }}
 */
function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) {
    [r1, g1, b1] = [c, x, 0];
  } else if (hue < 120) {
    [r1, g1, b1] = [x, c, 0];
  } else if (hue < 180) {
    [r1, g1, b1] = [0, c, x];
  } else if (hue < 240) {
    [r1, g1, b1] = [0, x, c];
  } else if (hue < 300) {
    [r1, g1, b1] = [x, 0, c];
  } else {
    [r1, g1, b1] = [c, 0, x];
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

/**
 * Parse a CSS color string (`#rgb`, `#rrggbb`, `rgb()`, `rgba()`, `hsl()`,
 * `hsla()`, or standard CSS named color) into `{ r, g, b }`.
 * @param {string} input
 * @returns {{ r: number, g: number, b: number }|null}
 */
export function parseColor(input) {
  if (typeof input !== "string") {
    return null;
  }
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }

  const normalized = NAMED_COLORS[trimmed] ?? trimmed;

  if (normalized.startsWith("#")) {
    const hex = normalized.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    } else if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    }
    return null;
  }

  const rgbMatch = normalized.match(
    /^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*[0-9.%]+)?\s*\)$/
  );
  if (rgbMatch) {
    return {
      r: Math.round(clamp(Number(rgbMatch[1]), 0, 255)),
      g: Math.round(clamp(Number(rgbMatch[2]), 0, 255)),
      b: Math.round(clamp(Number(rgbMatch[3]), 0, 255)),
    };
  }

  const hslMatch = normalized.match(
    /^hsla?\(\s*(-?[0-9.]+)(?:deg)?\s*[,\s]\s*([0-9.]+)%\s*[,\s]\s*([0-9.]+)%(?:\s*[,/]\s*[0-9.%]+)?\s*\)$/
  );
  if (hslMatch) {
    return hslToRgb(Number(hslMatch[1]), Number(hslMatch[2]), Number(hslMatch[3]));
  }

  return null;
}

/**
 * Format an `{ r, g, b }` object as `#rrggbb`.
 * @param {{ r: number, g: number, b: number }} rgb
 * @returns {string}
 */
export function rgbToHex({ r, g, b }) {
  const toHex = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Parse a stop position key: `"HH:MM"` / `"HH:MM:SS"` (time of day) or numeric `0..1`.
 * @param {string|number} key
 * @returns {{ t: number, isTimeOfDay: boolean }|null}
 */
function parseStopPosition(key) {
  if (typeof key === "number" && Number.isFinite(key)) {
    return { t: clamp(key, 0, 1), isTimeOfDay: false };
  }
  const str = String(key).trim();
  const timeMatch = str.match(TIME_KEY_PATTERN);
  if (timeMatch) {
    const hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    const seconds = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
    if (hours > 24 || minutes > 59 || seconds > 59 || (hours === 24 && (minutes > 0 || seconds > 0))) {
      return null;
    }
    const totalSeconds = hours * 3600 + minutes * 60 + seconds;
    return { t: totalSeconds / SECONDS_PER_DAY, isTimeOfDay: true };
  }
  const numeric = Number(str);
  if (str !== "" && Number.isFinite(numeric)) {
    return { t: clamp(numeric, 0, 1), isTimeOfDay: false };
  }
  return null;
}

/**
 * Time-based color gradient evaluator for entity history paths (#166).
 *
 * Supports two modes:
 * - `'relative'`: interpolates along the history time span (`[minMs, maxMs]`)
 * - `'time_of_day'`: interpolates by wall-clock time of day (`00:00`–`24:00`)
 */
export default class ColorGradient {
  /** @type {'relative'|'time_of_day'} */
  mode;
  /** @type {Array<{ t: number, rgb: { r: number, g: number, b: number } }>} */
  stops;
  /** @type {Map<string, Intl.DateTimeFormat>} */
  _tzFormatters = new Map();

  /**
   * @param {'relative'|'time_of_day'} mode
   * @param {Array<{ t: number, rgb: { r: number, g: number, b: number } }>} stops
   */
  constructor(mode, stops) {
    this.mode = mode;
    this.stops = [...stops].sort((a, b) => a.t - b.t);
  }

  /**
   * Parse `history_color_gradient` config into a `ColorGradient`, or `null` if unset/invalid.
   *
   * Accepted formats:
   * - Array of colors: `['blue', 'red']` (relative mode)
   * - Object with `colors` / `stops` and optional `mode`: `{ mode: 'time_of_day', colors: ['yellow', 'black'] }`
   * - Map of stops directly: `{ '06:00': 'yellow', '18:00': 'black' }` or `{ 0: 'blue', 1: 'red' }`
   * @param {*} config
   * @returns {ColorGradient|null}
   */
  static fromConfig(config) {
    if (!config) {
      return null;
    }

    if (config instanceof ColorGradient) {
      return config;
    }

    let mode = null;
    let stops = [];

    if (Array.isArray(config)) {
      mode = "relative";
      stops = ColorGradient._stopsFromColors(config);
    } else if (typeof config === "object") {
      if (config.mode) {
        const rawMode = String(config.mode).trim().toLowerCase().replace(/-/g, "_");
        if (rawMode === "time_of_day" || rawMode === "day") {
          mode = "time_of_day";
        } else if (rawMode === "relative" || rawMode === "path") {
          mode = "relative";
        } else {
          Logger.warn(`[ColorGradient]: Unknown gradient mode "${config.mode}", falling back to "relative"`);
          mode = "relative";
        }
      }

      if (Array.isArray(config.colors)) {
        stops = ColorGradient._stopsFromColors(config.colors);
      } else if (config.stops) {
        const parsed = ColorGradient._stopsFromEntries(config.stops);
        stops = parsed.stops;
        if (!mode && parsed.hasTimeOfDay) {
          mode = "time_of_day";
        }
      } else {
        // Direct stop map: { "06:00": "#ff0", "18:00": "#000" } or { 0: "blue", 1: "red" }
        const stopEntries = Object.entries(config).filter(([k]) => k !== "mode");
        const parsed = ColorGradient._stopsFromEntries(Object.fromEntries(stopEntries));
        stops = parsed.stops;
        if (!mode && parsed.hasTimeOfDay) {
          mode = "time_of_day";
        }
      }
    } else {
      Logger.warn("[ColorGradient]: Invalid history_color_gradient configuration");
      return null;
    }

    if (stops.length < 2) {
      Logger.warn("[ColorGradient]: history_color_gradient requires at least 2 valid color stops");
      return null;
    }

    return new ColorGradient(mode ?? "relative", stops);
  }

  /**
   * @private
   * @param {string[]} colors
   * @returns {Array<{ t: number, rgb: { r: number, g: number, b: number } }>}
   */
  static _stopsFromColors(colors) {
    const parsed = [];
    for (const color of colors) {
      const rgb = parseColor(color);
      if (!rgb) {
        Logger.warn(`[ColorGradient]: Ignoring unparseable color "${color}"`);
        continue;
      }
      parsed.push(rgb);
    }
    if (parsed.length < 2) {
      return [];
    }
    return parsed.map((rgb, idx) => ({
      t: idx / (parsed.length - 1),
      rgb,
    }));
  }

  /**
   * @private
   * @param {object|Array<{ at: string|number, color: string }>} input
   * @returns {{ stops: Array<{ t: number, rgb: { r: number, g: number, b: number } }>, hasTimeOfDay: boolean }}
   */
  static _stopsFromEntries(input) {
    const entries = Array.isArray(input)
      ? input.map((item) => [item?.at ?? item?.time, item?.color])
      : Object.entries(input);

    const stops = [];
    let hasTimeOfDay = false;

    for (const [key, color] of entries) {
      const pos = parseStopPosition(key);
      const rgb = parseColor(color);
      if (!pos || !rgb) {
        Logger.warn(`[ColorGradient]: Ignoring invalid gradient stop "${key}": "${color}"`);
        continue;
      }
      if (pos.isTimeOfDay) {
        hasTimeOfDay = true;
      }
      stops.push({ t: pos.t, rgb });
    }

    return { stops, hasTimeOfDay };
  }

  /**
   * Evaluate the gradient at normalized position `t` in `[0, 1]`.
   * @param {number} t
   * @returns {string} `#rrggbb` color
   */
  evaluate(t) {
    const pos = clamp(Number.isFinite(t) ? t : 0, 0, 1);
    const stops = this.stops;

    if (pos <= stops[0].t) {
      return rgbToHex(stops[0].rgb);
    }
    const last = stops[stops.length - 1];
    if (pos >= last.t) {
      return rgbToHex(last.rgb);
    }

    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (pos >= a.t && pos <= b.t) {
        const span = b.t - a.t;
        const f = span > 0 ? (pos - a.t) / span : 0;
        return rgbToHex({
          r: a.rgb.r + (b.rgb.r - a.rgb.r) * f,
          g: a.rgb.g + (b.rgb.g - a.rgb.g) * f,
          b: a.rgb.b + (b.rgb.b - a.rgb.b) * f,
        });
      }
    }

    return rgbToHex(last.rgb);
  }

  /**
   * Compute the `#rrggbb` color for a `Date` timestamp.
   * @param {Date} timestamp
   * @param {number} minMs Earliest timestamp in the path (ms)
   * @param {number} maxMs Latest timestamp in the path (ms)
   * @param {string} [timeZone] Optional IANA time zone (e.g. from `hass.config.time_zone`)
   * @returns {string}
   */
  getColorForTimestamp(timestamp, minMs, maxMs, timeZone) {
    if (this.mode === "time_of_day") {
      return this.evaluate(this._timeOfDayFraction(timestamp, timeZone));
    }
    const tsMs = timestamp instanceof Date ? timestamp.getTime() : Number(timestamp);
    if (!Number.isFinite(tsMs) || !Number.isFinite(minMs) || !Number.isFinite(maxMs) || maxMs <= minMs) {
      return this.evaluate(1);
    }
    return this.evaluate((tsMs - minMs) / (maxMs - minMs));
  }

  /**
   * @private
   * @param {Date} date
   * @param {string} [timeZone]
   * @returns {number}
   */
  _timeOfDayFraction(date, timeZone) {
    const d = date instanceof Date ? date : new Date(date);
    if (timeZone) {
      try {
        let fmt = this._tzFormatters.get(timeZone);
        if (!fmt) {
          fmt = new Intl.DateTimeFormat("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
            timeZone,
          });
          this._tzFormatters.set(timeZone, fmt);
        }
        const parts = fmt.formatToParts(d);
        const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
        const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
        const s = Number(parts.find((p) => p.type === "second")?.value ?? 0);
        return (h * 3600 + m * 60 + s) / SECONDS_PER_DAY;
      } catch (e) {
        Logger.debug(`[ColorGradient]: Invalid timeZone "${timeZone}", falling back to local time`, e);
      }
    }
    return (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / SECONDS_PER_DAY;
  }
}
