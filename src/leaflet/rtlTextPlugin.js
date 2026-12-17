import maplibregl from "maplibre-gl";
import rtlTextPluginSource from "./rtlTextPluginSource.js";
import Logger from "../util/Logger.js";

let registered = false;

/**
 * Register the bundled Mapbox RTL text plugin once with MapLibre GL so
 * right-to-left scripts (Hebrew, Arabic, etc.) render in the right order.
 * Uses lazy loading so workers only load the plugin when RTL text appears.
 * @param {object} [deps]
 * @param {object} [deps.maplibre]
 * @param {string} [deps.source]
 * @param {typeof URL|null} [deps.urlApi]
 */
export function ensureRTLTextPlugin({
  maplibre = maplibregl,
  source = rtlTextPluginSource,
  urlApi = typeof URL !== "undefined" ? URL : null,
} = {}) {
  if (registered || !source || typeof Blob === "undefined" || typeof urlApi?.createObjectURL !== "function") {
    return;
  }
  if (typeof maplibre?.setRTLTextPlugin !== "function") {
    return;
  }
  const status = maplibre.getRTLTextPluginStatus?.();
  if (status && status !== "unavailable") {
    registered = true;
    return;
  }
  registered = true;
  try {
    const blob = new Blob([source], { type: "application/javascript" });
    const blobUrl = urlApi.createObjectURL(blob);
    Promise.resolve(maplibre.setRTLTextPlugin(blobUrl, true)).catch((err) => {
      Logger.warn("[BaseLayer] Failed to register RTL text plugin", err);
    });
  } catch (err) {
    Logger.warn("[BaseLayer] Failed to register RTL text plugin", err);
  }
}

/**
 * Reset the registration guard (for unit tests).
 */
export function resetRTLTextPluginRegistration() {
  registered = false;
}
