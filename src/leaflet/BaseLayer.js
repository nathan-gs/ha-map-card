import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import TileLayer from "./TileLayer.js";
import Logger from "../util/Logger.js";
import { ensureMapTilesToken, refreshMapTilesToken, withMapTilesToken } from "../services/HaMapTilesTokenService.js";

// On the map, not the layer: only Leaflet tile layers report their own limits,
// and marker clustering throws without a maximum. The floor is 1 because at
// Leaflet zoom 0 the adapter drives MapLibre to -1, outside its range.
export const MAP_MIN_ZOOM = 1;
export const MAP_MAX_ZOOM = 20;

// Browsers keep about 16 live WebGL contexts and drop the oldest, so a dashboard
// full of map cards loses its first ones for good - nothing frees a slot for
// MapLibre to reclaim. A transient loss does get restored, hence the grace.
export const CONTEXT_RESTORE_GRACE = 2000;

let webGL2Supported;

/**
 * Probe WebGL2 support once and cache the result.
 * Rules out iOS below 15, older Android tablets, and blocklisted drivers.
 * @returns {boolean}
 */
export function supportsWebGL2() {
  if (webGL2Supported === undefined) {
    try {
      const context = document.createElement("canvas").getContext("webgl2");
      webGL2Supported = Boolean(context);
      // Contexts are scarce; the probe must not keep one.
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webGL2Supported = false;
    }
  }
  return webGL2Supported;
}

/**
 * Reset the cached WebGL2 probe result (for unit tests).
 */
export function resetWebGL2SupportCache() {
  webGL2Supported = undefined;
}

/**
 * Safely detach a Leaflet/MapLibre layer without throwing if partially added.
 * @param {object|null} layer
 */
export function safeRemove(layer) {
  try {
    layer?.remove();
  } catch {
    // Already detached or never finished adding.
  }
}

/**
 * Register any string style templates on `urlResolver` so entity state changes
 * trigger `onReload`.
 * @param {object|null|undefined} urlResolver
 * @param {import("../configs/VectorStyleConfig.js").default} styleConfig
 * @param {Function} onReload
 */
export function registerStyleTemplates(urlResolver, styleConfig, onReload) {
  if (!urlResolver) {
    return;
  }
  const reloadProxy = { setUrl: onReload };
  const urls = new Set([styleConfig.light, styleConfig.dark].filter((s) => typeof s === "string"));
  urls.forEach((template) => urlResolver.registerLayer(reloadProxy, template));
}

/**
 * Resolve origin-relative or path-relative sprite URLs against `baseUrl`.
 * MapLibre rejects relative sprite URLs. The glyph URL is left alone: URL
 * encoding would mangle its `{fontstack}` and `{range}` placeholders.
 * @param {object} style
 * @param {string} baseUrl
 * @returns {object}
 */
function normalizeSpriteUrls(style, baseUrl) {
  const normalized = { ...style };
  if (typeof normalized.sprite === "string") {
    normalized.sprite = new URL(normalized.sprite, baseUrl).href;
  } else if (Array.isArray(normalized.sprite)) {
    normalized.sprite = normalized.sprite.map((sprite) => ({
      ...sprite,
      url: new URL(sprite.url, baseUrl).href,
    }));
  }
  return normalized;
}

/**
 * Load a MapLibre style specification from a URL or inline object.
 * @param {string|object} styleInput
 * @param {object} [urlResolver]
 * @returns {Promise<object>}
 */
export async function loadStyle(styleInput, urlResolver) {
  if (typeof styleInput === "string") {
    const resolvedUrl = urlResolver ? urlResolver.resolveUrl(styleInput) : styleInput;
    const response = await fetch(resolvedUrl);
    if (!response.ok) {
      throw new Error(`Failed to load vector style "${resolvedUrl}": ${response.status} ${response.statusText}`);
    }
    const style = await response.json();
    return normalizeSpriteUrls(style, new URL(resolvedUrl, location.href).href);
  }

  if (styleInput !== null && typeof styleInput === "object") {
    return normalizeSpriteUrls(styleInput, location.href);
  }

  throw new Error("Invalid vector style configuration.");
}

/**
 * MapLibre `transformRequest`: resolves root-relative URLs against the HA
 * instance origin for blob workers and attaches HA's `X-Map-Tiles-Token` on
 * `/api/map_tiles/` requests.
 * @param {string} url
 * @returns {{ url: string, headers?: Record<string, string> }}
 */
export function resolveWorkerRequest(url) {
  return withMapTilesToken(url);
}

/**
 * Wait until Leaflet's map has an initial center & zoom set (`whenReady`),
 * since `@maplibre/maplibre-gl-leaflet` reads `map.getCenter()` in `onAdd`.
 * @param {object} map
 * @returns {Promise<void>}
 */
export function whenMapReady(map) {
  return typeof map?.whenReady === "function"
    ? new Promise((resolve) => map.whenReady(resolve))
    : Promise.resolve();
}

/**
 * Create and attach the map's base layer: MapLibre GL vector tiles when
 * `vectorStyle` is configured and WebGL2 is available, with automatic fallback
 * to the raster `tileLayer` on unsupported browsers, fetch/init failures, or
 * unrecovered WebGL context loss.
 * @param {object} params
 * @param {object} params.map Leaflet map instance
 * @param {import("../configs/VectorStyleConfig.js").default|null} params.vectorStyle
 * @param {import("../configs/TileLayerConfig.js").default|null} params.tileLayer
 * @param {object} [params.urlResolver]
 * @param {object} [params.hass]
 * @param {boolean} [params.darkMode]
 * @param {string|null} [params.customAttribution]
 * @param {Function} [params.createVectorLayerFn]
 * @returns {{ setDarkMode: (darkMode: boolean) => void, cleanup: () => void, ready: Promise<void> }}
 */
export function createBaseLayer({
  map,
  vectorStyle,
  tileLayer,
  urlResolver,
  hass = null,
  darkMode = false,
  customAttribution = null,
  createVectorLayerFn = maplibreGL,
}) {
  let destroyed = false;
  let rasterAttached = false;
  let vector = false;
  let layer = null;
  let fallbackTimeout;
  let contextLost = false;

  // Tracked apart because a failed request must roll back to what is displayed,
  // not to the opposite of what it asked for - with several in flight those are
  // different, and guessing wrong makes the next toggle a permanent no-op.
  let appliedDarkMode = Boolean(darkMode);
  let requestedDarkMode = Boolean(darkMode);
  let latestRequest = 0;

  const attachRasterFallback = () => {
    if (destroyed || rasterAttached || !tileLayer) {
      return;
    }
    rasterAttached = true;
    const tileUrl = urlResolver ? urlResolver.resolveUrl(tileLayer.url) : tileLayer.url;
    const tileOptions = { ...tileLayer.options };
    if (typeof tileOptions.attribution === "string" && urlResolver) {
      tileOptions.attribution = urlResolver.resolveUrl(tileOptions.attribution);
    }
    const rasterLayer = new TileLayer(tileUrl, tileOptions);
    map.addLayer(rasterLayer);
    rasterLayer.bringToBack?.();
    urlResolver?.registerLayer(rasterLayer, tileLayer.url);
  };

  const handleVisibilityChange = () => {
    if (contextLost) {
      scheduleSwap();
    }
  };

  const stopWatchingContext = () => {
    clearTimeout(fallbackTimeout);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };

  const cleanup = () => {
    destroyed = true;
    vector = false;
    stopWatchingContext();
  };

  const swapToRaster = () => {
    vector = false;
    stopWatchingContext();
    safeRemove(layer);
    layer = null;
    attachRasterFallback();
  };

  const scheduleSwap = () => {
    clearTimeout(fallbackTimeout);
    // Backgrounding also drops the context, and there it comes back on return.
    // Running the clock then would make switching apps enough to lose vector.
    if (!vector || destroyed || document.hidden) {
      return;
    }
    fallbackTimeout = window.setTimeout(swapToRaster, CONTEXT_RESTORE_GRACE);
  };

  const applyStyle = (newDarkMode, forceReload = false) => {
    if (destroyed) {
      return;
    }
    const nextDarkMode = Boolean(newDarkMode);
    if (!vector) {
      requestedDarkMode = nextDarkMode;
      return;
    }
    if (!forceReload && (!vectorStyle.hasDarkVariant || nextDarkMode === requestedDarkMode)) {
      return;
    }
    requestedDarkMode = nextDarkMode;
    const request = ++latestRequest;

    loadStyle(vectorStyle.getStyle(requestedDarkMode), urlResolver)
      .then((style) => {
        if (!destroyed && vector && request === latestRequest) {
          appliedDarkMode = requestedDarkMode;
          layer.getMaplibreMap()?.setStyle(style);
        }
      })
      .catch((err) => {
        Logger.warn("[BaseLayer] Failed to update vector style", err);
        if (request === latestRequest) {
          requestedDarkMode = appliedDarkMode;
        }
      });
  };

  if (!vectorStyle || !supportsWebGL2()) {
    attachRasterFallback();
    return { setDarkMode: () => {}, cleanup, ready: Promise.resolve() };
  }

  const ready = (async () => {
    const fetchedDarkMode = requestedDarkMode;
    let style;
    try {
      [style] = await Promise.all([
        loadStyle(vectorStyle.getStyle(fetchedDarkMode), urlResolver),
        whenMapReady(map),
        ensureMapTilesToken(hass),
      ]);
    } catch (err) {
      Logger.warn("[BaseLayer] Failed to load vector style, falling back to raster tiles", err);
      attachRasterFallback();
      return;
    }

    if (destroyed) {
      return;
    }

    try {
      layer = createVectorLayerFn({
        style,
        // Draws CJK, kana and hangul with a device font (matching HA's /static/map/ glyph subset).
        localIdeographFontFamily: "sans-serif",
        transformRequest: resolveWorkerRequest,
        ...(customAttribution ? { attributionControl: { customAttribution } } : {}),
      });
      // The plugin builds the MapLibre map in `onAdd`, so a refused context, a
      // blocked worker or a rejected blob URL throws here.
      layer.addTo(map);
      // Keep the vector base layer behind any synchronously-added tile_layers or WMS overlays.
      const container = layer.getContainer?.();
      const tilePane = map.getPane?.("tilePane");
      if (container && tilePane?.firstChild && tilePane.firstChild !== container) {
        tilePane.insertBefore(container, tilePane.firstChild);
      }
    } catch (err) {
      Logger.warn("[BaseLayer] Failed to initialize MapLibre GL layer, falling back to raster tiles", err);
      safeRemove(layer);
      layer = null;
      attachRasterFallback();
      return;
    }

    vector = true;
    appliedDarkMode = fetchedDarkMode;

    const glMap = layer.getMaplibreMap?.();
    glMap?.on?.("webglcontextlost", () => {
      contextLost = true;
      scheduleSwap();
    });
    glMap?.on?.("webglcontextrestored", () => {
      contextLost = false;
      clearTimeout(fallbackTimeout);
    });
    glMap?.on?.("error", (ev) => {
      if (ev?.error?.status === 403) {
        refreshMapTilesToken();
      }
    });

    document.addEventListener("visibilitychange", handleVisibilityChange);
    map.on?.("unload", cleanup);
    registerStyleTemplates(urlResolver, vectorStyle, () => applyStyle(requestedDarkMode, true));

    if (requestedDarkMode !== appliedDarkMode && vectorStyle.hasDarkVariant) {
      applyStyle(requestedDarkMode, true);
    }
  })();

  return {
    setDarkMode: (newDarkMode) => applyStyle(newDarkMode),
    cleanup,
    ready,
  };
}
