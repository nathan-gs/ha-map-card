import EntityConfig from "./EntityConfig.js";

/**
 * Configuration for a Home Assistant `geo_location_sources` entry (#70).
 * Accepts either a source string (e.g. `"blitzortung"` or `"all"`) or an
 * object `{ source: "blitzortung", ...entityOptions }` whose remaining keys
 * are applied as EntityConfig options to each matched `geo_location.*` entity.
 */
export default class GeoLocationSourceConfig {
  /** @type {string} */
  source;
  /** @type {object} */
  options;

  /**
   * @param {string|object} config
   */
  constructor(config) {
    if (typeof config === "string" || config instanceof String) {
      const source = String(config).trim();
      if (!source) {
        throw new Error("geo_location_sources entry must be a non-empty source name");
      }
      this.source = source;
      this.options = {};
      return;
    }

    if (config && typeof config === "object") {
      const source = typeof config.source === "string" ? config.source.trim() : "";
      if (!source) {
        throw new Error("geo_location_sources object entry requires a non-empty 'source' property");
      }
      const options = { ...config };
      delete options.source;
      delete options.entity;
      this.source = source;
      this.options = options;
      return;
    }

    throw new Error("Invalid geo_location_sources entry");
  }

  /** @returns {boolean} True when this entry matches every `geo_location.*` source */
  get isAll() {
    return this.source === "all";
  }

  /**
   * Returns true if the given Home Assistant entity matches this source rule.
   * @param {string} entityId
   * @param {object} stateObj
   * @returns {boolean}
   */
  matches(entityId, stateObj) {
    if (typeof entityId !== "string" || !entityId.startsWith("geo_location.") || !stateObj) {
      return false;
    }
    if (this.isAll) {
      return true;
    }
    return stateObj.attributes?.source === this.source;
  }

  /**
   * Build an `EntityConfig` for a matched `geo_location.*` entity.
   * @param {string} entityId
   * @param {object} [entityDefaults]
   * @returns {EntityConfig}
   */
  toEntityConfig(entityId, entityDefaults = {}) {
    return new EntityConfig(
      { ...this.options, entity: entityId },
      {
        historyStart: entityDefaults.historyStart ?? null,
        historyEnd: entityDefaults.historyEnd ?? null,
        historyColorGradient: entityDefaults.historyColorGradient ?? null,
        dateRangeManagerEnabled: Boolean(entityDefaults.dateRangeManagerEnabled),
      }
    );
  }
}
