import Logger from "./Logger.js";

const STATES_PATTERN = /{{\s*states\(\s*['"]([^'"]+)['"]\s*\)\s*}}/g;
const STATE_ATTR_PATTERN = /{{\s*state_attr\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*\)\s*}}/g;
const SIMPLE_EXPR_PATTERN = /{{\s*(?:states\(\s*['"][^'"]+['"]\s*\)|state_attr\(\s*['"][^'"]+['"]\s*,\s*['"][^'"]+['"]\s*\))\s*}}/g;

/**
 * Returns true if the string contains Jinja-style template delimiters (`{{` or `{%`).
 * @param {*} value
 * @returns {boolean}
 */
export function hasTemplate(value) {
  return typeof value === "string" && (value.includes("{{") || value.includes("{%"));
}

/**
 * Returns true if the template only uses simple `{{ states('...') }}` and/or
 * `{{ state_attr('...', '...') }}` expressions that can be resolved synchronously
 * from `hass.states` without a Home Assistant WebSocket `render_template` subscription.
 * @param {string} template
 * @returns {boolean}
 */
export function isSimpleTemplate(template) {
  if (!hasTemplate(template) || template.includes("{%")) {
    return false;
  }
  const stripped = template.replace(SIMPLE_EXPR_PATTERN, "");
  return !stripped.includes("{{") && !stripped.includes("}}");
}

/**
 * Synchronously resolve `{{ states('entity_id') }}` and
 * `{{ state_attr('entity_id', 'attribute') }}` placeholders using `hass.states`.
 * @param {string} template
 * @param {object} hass
 * @returns {string}
 */
export function resolveSimpleTemplate(template, hass) {
  if (typeof template !== "string") {
    return "";
  }
  const states = hass?.states;
  const resolved = template
    .replace(STATES_PATTERN, (_match, entityId) => {
      const stateObj = states?.[entityId];
      if (!stateObj) {
        Logger.debug(`[TemplateResolver]: ${entityId} not found in hass.states`);
        return "";
      }
      return stateObj.state != null ? String(stateObj.state) : "";
    })
    .replace(STATE_ATTR_PATTERN, (_match, entityId, attr) => {
      const val = states?.[entityId]?.attributes?.[attr];
      if (val === undefined || val === null) {
        Logger.debug(`[TemplateResolver]: ${entityId}.${attr} not found in hass.states`);
        return "";
      }
      return String(val);
    });
  return resolved.trim();
}

/**
 * Subscribe to Home Assistant's `render_template` WebSocket command for full
 * Jinja2 templates. Returns a cleanup function that safely unsubscribes even if
 * called before the subscription promise resolves.
 * @param {object} hass
 * @param {string} template
 * @param {(result: string) => void} onResult
 * @param {object} [variables]
 * @returns {() => void}
 */
export function subscribeRenderTemplate(hass, template, onResult, variables = {}) {
  if (typeof hass?.connection?.subscribeMessage !== "function") {
    Logger.debug("[TemplateResolver]: hass.connection.subscribeMessage unavailable; skipping Jinja2 template subscription");
    return () => {};
  }

  let cancelled = false;
  let unsubscribeFn = null;

  const subPromise = hass.connection.subscribeMessage(
    (msg) => {
      if (cancelled || !msg || msg.result === undefined) {
        return;
      }
      const value = msg.result == null ? "" : String(msg.result).trim();
      onResult(value);
    },
    {
      type: "render_template",
      template,
      variables,
    }
  );

  Promise.resolve(subPromise)
    .then((unsub) => {
      if (typeof unsub !== "function") {
        return;
      }
      if (cancelled) {
        unsub();
      } else {
        unsubscribeFn = unsub;
      }
    })
    .catch((error) => {
      if (!cancelled) {
        Logger.warn(`[TemplateResolver]: Failed to subscribe to template "${template}"`, error);
      }
    });

  return () => {
    cancelled = true;
    if (unsubscribeFn) {
      try {
        unsubscribeFn();
      } catch (e) {
        Logger.debug("[TemplateResolver]: Error unsubscribing template", e);
      }
      unsubscribeFn = null;
    }
  };
}
