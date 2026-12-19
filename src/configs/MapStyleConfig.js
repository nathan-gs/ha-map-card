import Logger from "../util/Logger.js";

export const MAP_STYLES = Object.freeze([
  "default",
  "colorful",
  "natural",
  "muted",
  "gray",
  "toner",
  "neon",
]);

export const DEFAULT_MAP_STYLE = "default";

const DARK_ONLY_STYLES = new Set(["neon"]);

/**
 * Convert snake_case keys to camelCase recursively.
 * @param {*} value
 * @returns {*}
 */
function camelCaseKeys(value) {
  if (Array.isArray(value)) {
    return value.map(camelCaseKeys);
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const camel = k.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
      out[camel] = camelCaseKeys(v);
    }
    return out;
  }
  return value;
}

/**
 * Configuration for vector `map_style` presets and recoloring (matching Home
 * Assistant's official map card `map_style` option).
 */
export default class MapStyleConfig {
  /** @type {string} */
  base;
  /** @type {Record<string, string>|null} */
  colors;
  /** @type {Record<string, string>|null} */
  colorsDark;
  /** @type {object|null} */
  recolor;
  /** @type {Record<string, boolean|number>|null} */
  layers;
  /** @type {object|null} */
  text;

  /**
   * @param {string|object} inputConfig
   */
  constructor(inputConfig) {
    this.base = DEFAULT_MAP_STYLE;
    this.colors = null;
    this.colorsDark = null;
    this.recolor = null;
    this.layers = null;
    this.text = null;

    if (typeof inputConfig === "string") {
      const name = inputConfig.trim().toLowerCase();
      if (MAP_STYLES.includes(name)) {
        this.base = name;
      } else if (name) {
        Logger.warn(`[MapStyleConfig]: Unknown map_style "${inputConfig}", falling back to "${DEFAULT_MAP_STYLE}"`);
      }
      return;
    }

    if (inputConfig && typeof inputConfig === "object" && !Array.isArray(inputConfig)) {
      if (typeof inputConfig.base === "string") {
        const name = inputConfig.base.trim().toLowerCase();
        if (MAP_STYLES.includes(name)) {
          this.base = name;
        } else if (name) {
          Logger.warn(`[MapStyleConfig]: Unknown map_style base "${inputConfig.base}", falling back to "${DEFAULT_MAP_STYLE}"`);
        }
      }

      if (inputConfig.colors && typeof inputConfig.colors === "object") {
        this.colors = camelCaseKeys(inputConfig.colors);
      }
      const rawDark = inputConfig.colors_dark ?? inputConfig.colorsDark;
      if (rawDark && typeof rawDark === "object") {
        this.colorsDark = camelCaseKeys(rawDark);
      }
      if (inputConfig.recolor && typeof inputConfig.recolor === "object") {
        this.recolor = camelCaseKeys(inputConfig.recolor);
      }
      if (inputConfig.layers && typeof inputConfig.layers === "object") {
        this.layers = camelCaseKeys(inputConfig.layers);
      }
      if (inputConfig.text && typeof inputConfig.text === "object") {
        this.text = camelCaseKeys(inputConfig.text);
      }
      return;
    }

    Logger.warn("[MapStyleConfig]: Invalid map_style configuration, falling back to default");
  }

  /** @returns {boolean} True when this style is a no-op (untouched default style) */
  get isIdentity() {
    return (
      this.base === DEFAULT_MAP_STYLE &&
      !this.colors &&
      !this.colorsDark &&
      !this.recolor &&
      !this.layers &&
      !this.text
    );
  }

  /** @returns {boolean} True if dark and light modes produce different styles */
  get hasDarkVariant() {
    if (DARK_ONLY_STYLES.has(this.base)) {
      return false;
    }
    return true;
  }

  /**
   * Whether to select the dark base style & `colors_dark` palette.
   * @param {boolean} darkMode
   * @returns {boolean}
   */
  useDarkBase(darkMode) {
    return DARK_ONLY_STYLES.has(this.base) ? true : Boolean(darkMode);
  }

  /**
   * Whether the rendered map surface is dark (accounting for dark-only styles
   * such as `neon` and `recolor.invert_brightness`).
   * @param {boolean} darkMode
   * @returns {boolean}
   */
  isDarkStyle(darkMode) {
    const dark = this.useDarkBase(darkMode);
    return this.recolor?.invertBrightness ? !dark : dark;
  }
}
