import EntityConfig from "./EntityConfig.js";
import Logger from "../util/Logger.js";

const REGEX_SPECIAL_CHARS = /[.+^${}()|[\]\\]/g;

/**
 * Returns true if the entity pattern contains a glob wildcard (`*` or `?`)
 * or uses `/regex/` syntax.
 * @param {*} value
 * @returns {boolean}
 */
export function hasWildcard(value) {
  if (typeof value !== "string" && !(value instanceof String)) {
    return false;
  }
  const str = String(value).trim();
  if (!str) {
    return false;
  }
  if (str.length >= 2 && str.startsWith("/") && str.endsWith("/")) {
    return true;
  }
  return str.includes("*") || str.includes("?");
}

/**
 * Compile a glob pattern (`*`, `?`), `/regex/` string, or exact entity ID into a
 * predicate `(entityId: string) => boolean`.
 * @param {string} pattern
 * @returns {(entityId: string) => boolean}
 */
export function compileEntityPattern(pattern) {
  if (typeof pattern !== "string" && !(pattern instanceof String)) {
    return () => false;
  }
  const str = String(pattern).trim();
  if (!str) {
    return () => false;
  }

  if (str.length >= 2 && str.startsWith("/") && str.endsWith("/")) {
    try {
      const regex = new RegExp(str.slice(1, -1));
      return (entityId) => typeof entityId === "string" && regex.test(entityId);
    } catch (e) {
      Logger.warn(`[EntityFilterConfig]: Invalid regex pattern "${str}"`, e);
      return () => false;
    }
  }

  if (!str.includes("*") && !str.includes("?")) {
    return (entityId) => entityId === str;
  }

  const escaped = str
    .replace(REGEX_SPECIAL_CHARS, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  const regex = new RegExp(`^${escaped}$`);
  return (entityId) => typeof entityId === "string" && regex.test(entityId);
}

/**
 * Normalize a single include/exclude filter entry into `{ pattern, matcher, options }`.
 * Supports strings (`"person.*"`), entity option objects (`{ entity: "person.*", color: "red" }`),
 * and `auto-entities`-style objects (`{ entity_id: "person.*", options: { color: "red" } }`).
 * @param {string|object} entry
 * @returns {{ pattern: string, matcher: (entityId: string) => boolean, options: object }|null}
 */
function parseFilterRule(entry) {
  if (typeof entry === "string" || entry instanceof String) {
    const pattern = String(entry).trim();
    if (!pattern) return null;
    return {
      pattern,
      matcher: compileEntityPattern(pattern),
      options: {},
    };
  }

  if (entry && typeof entry === "object") {
    const rawPattern = entry.entity ?? entry.entity_id;
    const pattern = (typeof rawPattern === "string" || rawPattern instanceof String)
      ? String(rawPattern).trim()
      : "";
    if (!pattern) {
      Logger.warn("[EntityFilterConfig]: Ignoring filter entry without 'entity' or 'entity_id'");
      return null;
    }
    const nestedOptions = entry.options && typeof entry.options === "object" ? entry.options : {};
    const options = { ...nestedOptions, ...entry };
    delete options.entity;
    delete options.entity_id;
    delete options.options;
    return {
      pattern,
      matcher: compileEntityPattern(pattern),
      options,
    };
  }

  return null;
}

/**
 * Normalize a single value or array into an array.
 * @param {*} value
 * @returns {Array}
 */
function toArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Wildcard and include/exclude entity filter configuration (#183).
 */
export default class EntityFilterConfig {
  /** @type {Array<{ pattern: string, matcher: (entityId: string) => boolean, options: object }>} */
  include;
  /** @type {Array<{ pattern: string, matcher: (entityId: string) => boolean, options: object }>} */
  exclude;

  /**
   * @param {object|null|undefined} filterConfig Top-level `filter: { include, exclude }`
   * @param {Array} [wildcardEntities] Wildcard entries extracted from `entities:`
   */
  constructor(filterConfig = null, wildcardEntities = []) {
    const includeInputs = [
      ...toArray(wildcardEntities),
      ...toArray(filterConfig?.include),
    ];
    const excludeInputs = toArray(filterConfig?.exclude);

    this.include = includeInputs.map(parseFilterRule).filter(Boolean);
    this.exclude = excludeInputs.map(parseFilterRule).filter(Boolean);
  }

  /** @returns {boolean} True when at least one include/wildcard rule is configured */
  get hasRules() {
    return this.include.length > 0;
  }

  /**
   * Returns true if `entityId` matches any exclude pattern.
   * @param {string} entityId
   * @returns {boolean}
   */
  isExcluded(entityId) {
    return this.exclude.some((rule) => rule.matcher(entityId));
  }

  /**
   * Returns the index of the first matching include rule for `entityId`, or `-1`
   * if not included or explicitly excluded.
   * @param {string} entityId
   * @returns {number}
   */
  matchRuleIndex(entityId) {
    if (this.isExcluded(entityId)) {
      return -1;
    }
    for (let i = 0; i < this.include.length; i++) {
      if (this.include[i].matcher(entityId)) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Build an `EntityConfig` for a dynamically matched entity using the matching
   * include rule's options and card-level entity defaults.
   * @param {number} ruleIndex
   * @param {string} entityId
   * @param {object} [entityDefaults]
   * @returns {EntityConfig}
   */
  toEntityConfig(ruleIndex, entityId, entityDefaults = {}) {
    const rule = this.include[ruleIndex];
    return new EntityConfig(
      { ...(rule?.options ?? {}), entity: entityId },
      {
        historyStart: entityDefaults.historyStart ?? null,
        historyEnd: entityDefaults.historyEnd ?? null,
        historyColorGradient: entityDefaults.historyColorGradient ?? null,
        dateRangeManagerEnabled: Boolean(entityDefaults.dateRangeManagerEnabled),
      }
    );
  }
}
