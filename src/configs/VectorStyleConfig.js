import Logger from "../util/Logger.js";

export const HA_VECTOR_STYLES = Object.freeze({
  light: "/static/map/light.json",
  dark: "/static/map/dark.json",
});

/**
 * Check whether a value looks like an inline MapLibre Style Specification object
 * (as opposed to a `{ light, dark }` configuration wrapper).
 * @param {*} value
 * @returns {boolean}
 */
function isInlineStyleObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    value.version != null &&
    Array.isArray(value.layers)
  );
}

/**
 * Normalize a single style entry (URL string, `"ha"` preset, or inline style object).
 * @param {*} entry
 * @param {"light"|"dark"} mode
 * @returns {string|object|null}
 */
function normalizeEntry(entry, mode) {
  if (typeof entry === "string") {
    const trimmed = entry.trim();
    return trimmed === "ha" ? HA_VECTOR_STYLES[mode] : (trimmed || null);
  }
  return isInlineStyleObject(entry) ? entry : null;
}

export default class VectorStyleConfig {
  /** @type {string|object} */
  light;
  /** @type {string|object} */
  dark;

  /**
   * @param {string|object} inputConfig
   */
  constructor(inputConfig) {
    const isWrapper =
      inputConfig !== null &&
      typeof inputConfig === "object" &&
      !Array.isArray(inputConfig) &&
      !isInlineStyleObject(inputConfig);

    const raw = isWrapper ? inputConfig : { light: inputConfig, dark: inputConfig };
    const light = normalizeEntry(raw.light, "light");
    const dark = normalizeEntry(raw.dark, "dark");

    if (!light && !dark) {
      throw new Error("vector_style must be 'ha', a style URL, a style object, or an object with 'light' and/or 'dark' keys.");
    }

    this.light = light ?? dark;
    this.dark = dark ?? light;

    Logger.debug(`[VectorStyleConfig]: created with light: ${typeof this.light === "string" ? this.light : "<inline>"}, dark: ${typeof this.dark === "string" ? this.dark : "<inline>"}`);
  }

  /** @returns {boolean} */
  get hasDarkVariant() {
    return this.light !== this.dark;
  }

  /**
   * @param {boolean} darkMode
   * @returns {string|object}
   */
  getStyle(darkMode) {
    return darkMode ? this.dark : this.light;
  }
}
