const HTML_ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/**
 * Escape a value that is shown as text but passed on as HTML. Leaflet puts a
 * tooltip's string content in the page as HTML.
 * @param {*} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

/**
 * A CSS `url()` for any URL. Without quotes, a space or bracket in the URL
 * makes the whole declaration invalid.
 * @param {*} url
 * @returns {string}
 */
export function cssUrl(url) {
  return `url("${String(url ?? "").replace(/["\\\n\r\f]/g, encodeURIComponent)}")`;
}
