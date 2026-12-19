import Logger from "./Logger.js";

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Parse a time string `"HH:MM"` or `"HH:MM:SS"` into seconds since midnight.
 * @param {string} value
 * @returns {number|null}
 */
function parseTimeSeconds(value) {
  if (typeof value !== "string") {
    return null;
  }
  const match = value.trim().match(TIME_PATTERN);
  if (!match) {
    return null;
  }
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const s = match[3] ? parseInt(match[3], 10) : 0;
  if (h > 23 || m > 59 || s > 59) {
    return null;
  }
  return h * 3600 + m * 60 + s;
}

/**
 * Resolve a numeric threshold that may be a number, numeric string, or entity ID.
 * @param {number|string|undefined} bound
 * @param {object} hass
 * @returns {number|null}
 */
function resolveNumericBound(bound, hass) {
  if (bound === undefined || bound === null || bound === "") {
    return null;
  }
  if (typeof bound === "number") {
    return Number.isFinite(bound) ? bound : null;
  }
  const num = Number(bound);
  if (Number.isFinite(num)) {
    return num;
  }
  if (typeof bound === "string") {
    const entityState = hass?.states?.[bound]?.state;
    const entityNum = Number(entityState);
    return entityState !== undefined && entityState !== "" && Number.isFinite(entityNum)
      ? entityNum
      : null;
  }
  return null;
}

/**
 * Read the raw state or attribute value for a condition's target entity.
 * @param {object} cond
 * @param {object} hass
 * @param {string} defaultEntityId
 * @returns {{ exists: boolean, value: * }}
 */
function readEntityValue(cond, hass, defaultEntityId) {
  const targetId = cond.entity ?? cond.entity_id ?? defaultEntityId;
  const stateObj = targetId ? hass?.states?.[targetId] : undefined;
  if (!stateObj) {
    return { exists: false, value: undefined };
  }
  if (cond.attribute) {
    return { exists: true, value: stateObj.attributes?.[cond.attribute] };
  }
  return { exists: true, value: stateObj.state };
}

/**
 * Normalize a value or array into an array of strings.
 * @param {*} input
 * @returns {string[]}
 */
function toStringArray(input) {
  if (Array.isArray(input)) {
    return input.map((v) => String(v));
  }
  return [String(input)];
}

/**
 * Evaluate a `state` (or legacy state) condition.
 * @param {object} cond
 * @param {object} hass
 * @param {string} defaultEntityId
 * @returns {boolean}
 */
function evalStateCondition(cond, hass, defaultEntityId) {
  const { exists, value } = readEntityValue(cond, hass, defaultEntityId);
  const strValue = exists && value !== undefined && value !== null ? String(value) : null;

  if (cond.state !== undefined) {
    if (strValue === null) {
      return false;
    }
    const allowed = toStringArray(cond.state);
    if (!allowed.includes(strValue)) {
      return false;
    }
  }

  if (cond.state_not !== undefined) {
    if (strValue !== null) {
      const forbidden = toStringArray(cond.state_not);
      if (forbidden.includes(strValue)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Evaluate a `numeric_state` condition.
 * @param {object} cond
 * @param {object} hass
 * @param {string} defaultEntityId
 * @returns {boolean}
 */
function evalNumericStateCondition(cond, hass, defaultEntityId) {
  const { exists, value } = readEntityValue(cond, hass, defaultEntityId);
  if (!exists || value === undefined || value === null || value === "") {
    return false;
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return false;
  }

  const hasAbove = cond.above !== undefined && cond.above !== null && cond.above !== "";
  const hasBelow = cond.below !== undefined && cond.below !== null && cond.below !== "";
  if (!hasAbove && !hasBelow) {
    return false;
  }

  if (hasAbove) {
    const above = resolveNumericBound(cond.above, hass);
    if (above === null || !(numericValue > above)) {
      return false;
    }
  }

  if (hasBelow) {
    const below = resolveNumericBound(cond.below, hass);
    if (below === null || !(numericValue < below)) {
      return false;
    }
  }

  return true;
}

/**
 * Evaluate a `user` condition.
 * @param {object} cond
 * @param {object} hass
 * @returns {boolean}
 */
function evalUserCondition(cond, hass) {
  if (!Array.isArray(cond.users)) {
    return false;
  }
  const userId = hass?.user?.id;
  return Boolean(userId && cond.users.includes(userId));
}

/**
 * Evaluate a `screen` media-query condition.
 * @param {object} cond
 * @returns {boolean}
 */
function evalScreenCondition(cond) {
  if (typeof cond.media_query !== "string" || !cond.media_query.trim()) {
    return false;
  }
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return Boolean(window.matchMedia(cond.media_query).matches);
}

/**
 * Extract weekday (`mon`..`sun`) and seconds since midnight for `now` in `timeZone`.
 * @param {Date} now
 * @param {string|undefined} timeZone
 * @returns {{ weekday: string, seconds: number }}
 */
function getClockParts(now, timeZone) {
  if (timeZone) {
    try {
      const fmt = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
        timeZone,
      });
      const parts = fmt.formatToParts(now);
      const weekday = (parts.find((p) => p.type === "weekday")?.value ?? "").slice(0, 3).toLowerCase();
      const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
      const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
      const s = Number(parts.find((p) => p.type === "second")?.value ?? 0);
      if (WEEKDAYS.includes(weekday)) {
        return { weekday, seconds: h * 3600 + m * 60 + s };
      }
    } catch (e) {
      Logger.debug(`[ConditionEvaluator]: Invalid timeZone "${timeZone}", falling back to local time`, e);
    }
  }
  return {
    weekday: WEEKDAYS[now.getDay()],
    seconds: now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(),
  };
}

/**
 * Evaluate a `time` condition (`after`, `before`, `weekdays`).
 * @param {object} cond
 * @param {object} hass
 * @param {Date} now
 * @returns {boolean}
 */
function evalTimeCondition(cond, hass, now) {
  const { weekday, seconds } = getClockParts(now, hass?.config?.time_zone);

  if (Array.isArray(cond.weekdays) && cond.weekdays.length > 0) {
    const allowed = cond.weekdays.map((d) => String(d).trim().slice(0, 3).toLowerCase());
    if (!allowed.includes(weekday)) {
      return false;
    }
  }

  const afterSec = cond.after !== undefined ? parseTimeSeconds(cond.after) : null;
  const beforeSec = cond.before !== undefined ? parseTimeSeconds(cond.before) : null;

  if (cond.after !== undefined && afterSec === null) {
    return false;
  }
  if (cond.before !== undefined && beforeSec === null) {
    return false;
  }

  if (afterSec !== null && beforeSec !== null) {
    if (afterSec <= beforeSec) {
      return seconds >= afterSec && seconds < beforeSec;
    }
    // Overnight window (e.g. after 22:00, before 06:00)
    return seconds >= afterSec || seconds < beforeSec;
  }
  if (afterSec !== null) {
    return seconds >= afterSec;
  }
  if (beforeSec !== null) {
    return seconds < beforeSec;
  }
  return true;
}

/**
 * Evaluate a single Lovelace visibility condition for a given entity.
 * @param {object} cond
 * @param {object} hass
 * @param {string} defaultEntityId
 * @param {Date} now
 * @returns {boolean}
 */
export function checkCondition(cond, hass, defaultEntityId, now = new Date()) {
  if (!cond || typeof cond !== "object") {
    return true;
  }

  const type = cond.condition ?? "state";
  switch (type) {
    case "state":
      return evalStateCondition(cond, hass, defaultEntityId);
    case "numeric_state":
      return evalNumericStateCondition(cond, hass, defaultEntityId);
    case "user":
      return evalUserCondition(cond, hass);
    case "screen":
      return evalScreenCondition(cond);
    case "time":
      return evalTimeCondition(cond, hass, now);
    case "and":
      return Array.isArray(cond.conditions)
        ? cond.conditions.every((c) => checkCondition(c, hass, defaultEntityId, now))
        : true;
    case "or":
      return Array.isArray(cond.conditions) && cond.conditions.length > 0
        ? cond.conditions.some((c) => checkCondition(c, hass, defaultEntityId, now))
        : false;
    case "not":
      return Array.isArray(cond.conditions) && cond.conditions.length > 0
        ? !cond.conditions.every((c) => checkCondition(c, hass, defaultEntityId, now))
        : true;
    default:
      Logger.warn(`[ConditionEvaluator]: Unsupported condition type "${type}"`);
      return true;
  }
}

/**
 * Evaluate an array of visibility conditions (logical AND) for a given entity.
 * @param {Array<object>|null|undefined} conditions
 * @param {object} hass
 * @param {string} defaultEntityId
 * @param {Date} [now]
 * @returns {boolean}
 */
export function checkConditionsMet(conditions, hass, defaultEntityId, now = new Date()) {
  if (!Array.isArray(conditions) || conditions.length === 0) {
    return true;
  }
  return conditions.every((cond) => checkCondition(cond, hass, defaultEntityId, now));
}

/**
 * Recursively collect all `screen` condition media queries from condition lists.
 * @param {Array<object>|null|undefined} conditions
 * @returns {string[]}
 */
export function extractScreenMediaQueries(conditions) {
  const queries = new Set();
  const walk = (list) => {
    if (!Array.isArray(list)) return;
    for (const cond of list) {
      if (!cond || typeof cond !== "object") continue;
      if (cond.condition === "screen" && typeof cond.media_query === "string" && cond.media_query.trim()) {
        queries.add(cond.media_query.trim());
      }
      if (Array.isArray(cond.conditions)) {
        walk(cond.conditions);
      }
    }
  };
  walk(conditions);
  return [...queries];
}
