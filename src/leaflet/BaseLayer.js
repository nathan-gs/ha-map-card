import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import TileLayer from "./TileLayer.js";
import Logger from "../util/Logger.js";
import { ensureMapTilesToken, refreshMapTilesToken, withMapTilesToken } from "../services/HaMapTilesTokenService.js";
import { ensureRTLTextPlugin } from "./rtlTextPlugin.js";
import { applyMapStyle } from "./MapStyleTransform.js";

// On the map, not the layer: only Leaflet tile layers report their own limits,
// and marker clustering throws without a maximum. The floor is 1 because at
// Leaflet zoom 0 the adapter drives MapLibre to -1, outside its range.
export const MAP_MIN_ZOOM = 1;
export const MAP_MAX_ZOOM = 20;

// Browsers keep about 8-16 live WebGL contexts (Safari 8-16, Chromium 16) and
// drop the oldest with "WebGL context was lost." when exceeded. Staying below
// that cap and suspending off-screen layers avoids context eviction on dashboards
// full of map cards.
export const MAX_WEBGL_CONTEXTS = 8;

// A transient loss (e.g. GPU reset or backgrounding) can still occur; give it a
// brief grace period to restore before swapping to raster tiles.
export const CONTEXT_RESTORE_GRACE = 2000;

const VIEWPORT_MARGIN = 200;

let webGL2Supported;
const styleCache = new Map();
const activeVectorLayers = new Set();
let activeOverlayContexts = 0;

/**
 * Suspend off-screen vector base layers until a WebGL context slot is free.
 */
function evictOffscreenIfNeeded() {
  if (activeVectorLayers.size + activeOverlayContexts < MAX_WEBGL_CONTEXTS) {
    return;
  }
  for (const candidate of activeVectorLayers) {
    if (!candidate.isVisible()) {
      candidate.suspend();
      if (activeVectorLayers.size + activeOverlayContexts < MAX_WEBGL_CONTEXTS) {
        return;
      }
    }
  }
}

/**
 * Claim a WebGL context slot for a vector base layer, evicting an off-screen one if needed.
 * @param {{ isVisible: () => boolean, suspend: () => void }} entry
 * @returns {boolean}
 */
function claimBaseLayerSlot(entry) {
  evictOffscreenIfNeeded();
  if (activeVectorLayers.size + activeOverlayContexts >= MAX_WEBGL_CONTEXTS) {
    return false;
  }
  activeVectorLayers.add(entry);
  return true;
}

/**
 * Claim a WebGL context slot for a vector overlay layer.
 * @returns {boolean}
 */
export function acquireWebGLOverlaySlot() {
  evictOffscreenIfNeeded();
  if (activeVectorLayers.size + activeOverlayContexts >= MAX_WEBGL_CONTEXTS) {
    return false;
  }
  activeOverlayContexts++;
  return true;
}

/**
 * Release a previously claimed vector overlay WebGL context slot.
 */
export function releaseWebGLOverlaySlot() {
  if (activeOverlayContexts > 0) {
    activeOverlayContexts--;
  }
}

/**
 * Probe WebGL2 support once and cache the result.
 * Uses the zero-cost `WebGL2RenderingContext` global check in real browsers so
 * we don't spin up a throwaway GPU context or call `WEBGL_lose_context` (which
 * logs "WebGL context was lost." in Firefox). Blocklisted drivers are still
 * caught in `mountVectorLayer`'s try/catch and fall back to raster tiles.
 * @returns {boolean}
 */
export function supportsWebGL2() {
  if (webGL2Supported === undefined) {
    if (typeof WebGL2RenderingContext !== "undefined") {
      webGL2Supported = true;
    } else {
      try {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("webgl2");
        webGL2Supported = Boolean(context);
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        webGL2Supported = false;
      }
    }
  }
  return webGL2Supported;
}

/**
 * Reset the cached WebGL2 probe result, style cache, and active context pool (for unit tests).
 */
export function resetWebGL2SupportCache() {
  webGL2Supported = undefined;
  styleCache.clear();
  activeVectorLayers.clear();
  activeOverlayContexts = 0;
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
 * Caches in-flight and resolved style fetches by resolved URL across map cards.
 * @param {string|object} styleInput
 * @param {object} [urlResolver]
 * @param {{ bypassCache?: boolean }} [options]
 * @returns {Promise<object>}
 */
export async function loadStyle(styleInput, urlResolver, { bypassCache = false } = {}) {
  if (typeof styleInput === "string") {
    const resolvedUrl = urlResolver ? urlResolver.resolveUrl(styleInput) : styleInput;
    if (!bypassCache && styleCache.has(resolvedUrl)) {
      return styleCache.get(resolvedUrl);
    }
    const promise = (async () => {
      const response = await fetch(resolvedUrl);
      if (!response.ok) {
        throw new Error(`Failed to load vector style "${resolvedUrl}": ${response.status} ${response.statusText}`);
      }
      const style = await response.json();
      return normalizeSpriteUrls(style, new URL(resolvedUrl, location.href).href);
    })().catch((err) => {
      if (styleCache.get(resolvedUrl) === promise) {
        styleCache.delete(resolvedUrl);
      }
      throw err;
    });
    styleCache.set(resolvedUrl, promise);
    return promise;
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
 * @param {import("../configs/MapStyleConfig.js").default|null} [params.mapStyle]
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
  mapStyle = null,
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
  let visible = true;
  let suspended = false;
  // The style to mount the layer with, when it comes back after a suspend.
  let cachedStyle = null;
  // Whether a template in the style URL changed while there was no layer to update.
  let reloadOnMount = false;
  let intersectionObserver = null;
  let templatesRegistered = false;

  const resolveBaseDark = (dm) => (mapStyle ? mapStyle.useDarkBase(dm) : Boolean(dm));
  const loadStyled = async (dm, options = {}) => {
    const baseDark = resolveBaseDark(dm);
    const baseStyle = await loadStyle(vectorStyle.getStyle(baseDark), urlResolver, options);
    return applyMapStyle(baseStyle, mapStyle, baseDark);
  };
  const supportsDarkSwitch = () => Boolean(
    vectorStyle?.hasDarkVariant && (!mapStyle || mapStyle.hasDarkVariant)
  );
  // not to the opposite of what it asked for - with several in flight those are
  // different, and guessing wrong makes the next toggle a permanent no-op.
  let appliedDarkMode = Boolean(darkMode);
  let requestedDarkMode = Boolean(darkMode);
  let latestRequest = 0;

  const isContainerInViewport = (container) => {
    if (typeof container?.getBoundingClientRect !== "function") {
      return true;
    }
    const rect = container.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return true;
    }
    const vh = window.innerHeight || document.documentElement?.clientHeight || 0;
    const vw = window.innerWidth || document.documentElement?.clientWidth || 0;
    if (vh === 0 || vw === 0) {
      return true;
    }
    return (
      rect.bottom >= -VIEWPORT_MARGIN &&
      rect.top <= vh + VIEWPORT_MARGIN &&
      rect.right >= -VIEWPORT_MARGIN &&
      rect.left <= vw + VIEWPORT_MARGIN
    );
  };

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

  const poolEntry = {
    isVisible: () => visible,
    suspend: () => {
      if (destroyed || !vector) {
        return;
      }
      vector = false;
      suspended = true;
      activeVectorLayers.delete(poolEntry);
      stopWatchingContext();
      safeRemove(layer);
      layer = null;
    },
  };

  const cleanup = () => {
    destroyed = true;
    vector = false;
    suspended = false;
    activeVectorLayers.delete(poolEntry);
    intersectionObserver?.disconnect();
    intersectionObserver = null;
    stopWatchingContext();
    safeRemove(layer);
    layer = null;
  };

  const swapToRaster = () => {
    vector = false;
    suspended = false;
    activeVectorLayers.delete(poolEntry);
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

  const mountVectorLayer = (style, fetchedDarkMode) => {
    if (destroyed || vector) {
      return true;
    }
    if (!claimBaseLayerSlot(poolEntry)) {
      Logger.debug("[BaseLayer] WebGL context limit reached, falling back to raster tiles");
      attachRasterFallback();
      return false;
    }

    try {
      ensureRTLTextPlugin();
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
      activeVectorLayers.delete(poolEntry);
      safeRemove(layer);
      layer = null;
      attachRasterFallback();
      return false;
    }

    vector = true;
    suspended = false;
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
    if (!templatesRegistered) {
      templatesRegistered = true;
      map.on?.("unload", cleanup);
      registerStyleTemplates(urlResolver, vectorStyle, () => applyStyle(requestedDarkMode, true));
    }

    if (reloadOnMount || (requestedDarkMode !== appliedDarkMode && supportsDarkSwitch())) {
      reloadOnMount = false;
      applyStyle(requestedDarkMode, true);
    }
    return true;
  };

  const applyStyle = (newDarkMode, forceReload = false) => {
    if (destroyed) {
      return;
    }
    const nextDarkMode = Boolean(newDarkMode);
    if (!vector) {
      requestedDarkMode = nextDarkMode;
      reloadOnMount = reloadOnMount || forceReload;
      return;
    }
    if (!forceReload && (!supportsDarkSwitch() || nextDarkMode === requestedDarkMode)) {
      return;
    }
    requestedDarkMode = nextDarkMode;
    const request = ++latestRequest;

    loadStyled(requestedDarkMode, { bypassCache: forceReload })
      .then((style) => {
        if (!destroyed && request === latestRequest) {
          appliedDarkMode = nextDarkMode;
          cachedStyle = style;
          layer?.getMaplibreMap()?.setStyle(style);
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
        loadStyled(fetchedDarkMode),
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

    cachedStyle = style;

    const mapContainer = map.getContainer?.();
    if (typeof IntersectionObserver === "function" && mapContainer) {
      visible = isContainerInViewport(mapContainer);
      intersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        visible = entry.isIntersecting;
        if (visible && suspended && !destroyed && cachedStyle) {
          mountVectorLayer(cachedStyle, appliedDarkMode);
        }
      }, { rootMargin: `${VIEWPORT_MARGIN}px` });
      intersectionObserver.observe(mapContainer);

      if (!visible) {
        // Off-screen card: defer claiming a WebGL context until scrolled near the viewport.
        suspended = true;
        appliedDarkMode = fetchedDarkMode;
        return;
      }
    }

    mountVectorLayer(style, fetchedDarkMode);
  })();

  return {
    setDarkMode: (newDarkMode) => applyStyle(newDarkMode),
    cleanup,
    ready,
  };
}
