import L from "leaflet";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { acquireWebGLOverlaySlot, loadStyle, registerStyleTemplates, releaseWebGLOverlaySlot, resolveWorkerRequest, safeRemove, supportsWebGL2, whenMapReady } from "./BaseLayer.js";
import { ensureMapTilesToken, refreshMapTilesToken } from "../services/HaMapTilesTokenService.js";
import { ensureRTLTextPlugin } from "./rtlTextPlugin.js";
import Logger from "../util/Logger.js";

export default class VectorLayer extends L.Layer {
  /**
   * @param {import("../configs/VectorLayerConfig.js").default} config
   * @param {object} [params]
   * @param {object} [params.urlResolver]
   * @param {object} [params.hass]
   * @param {boolean} [params.darkMode]
   * @param {Function} [params.createVectorLayerFn]
   */
  constructor(config, { urlResolver = null, hass = null, darkMode = false, createVectorLayerFn = maplibreGL } = {}) {
    super();
    this._config = config;
    this._urlResolver = urlResolver;
    this._hass = hass;
    this._createVectorLayerFn = createVectorLayerFn;
    this._darkMode = Boolean(darkMode);
    this._appliedDarkMode = this._darkMode;
    this._active = false;
    this._glLayer = null;
    this._hasSlot = false;
    this._latestRequest = 0;
    this._templatesRegistered = false;
    this.ready = Promise.resolve();
  }

  /**
   * Called by Leaflet when the layer is added to the map (including via layer control).
   * @param {L.Map} map
   * @returns {this}
   */
  onAdd(map) {
    this._map = map;
    this._active = true;

    if (!supportsWebGL2()) {
      Logger.warn("[VectorLayer] WebGL2 is not supported; skipping vector overlay");
      return this;
    }

    if (!this._templatesRegistered) {
      this._templatesRegistered = true;
      registerStyleTemplates(this._urlResolver, this._config.style, () => this.reload());
    }

    const request = ++this._latestRequest;
    const fetchedDarkMode = this._darkMode;

    this.ready = (async () => {
      let style;
      try {
        [style] = await Promise.all([
          loadStyle(this._config.style.getStyle(fetchedDarkMode), this._urlResolver),
          whenMapReady(map),
          ensureMapTilesToken(this._hass),
        ]);
      } catch (err) {
        Logger.warn("[VectorLayer] Failed to load vector overlay style", err);
        return;
      }

      if (!this._active || request !== this._latestRequest || this._map !== map) {
        return;
      }

      const { opacity, zIndex, transformRequest: userTransform, ...restOptions } = this._config.options ?? {};
      const transformRequest = (url, resourceType) => {
        const resolved = resolveWorkerRequest(url);
        return userTransform ? userTransform(resolved.url, resourceType) : resolved;
      };
      if (!this._hasSlot && !acquireWebGLOverlaySlot()) {
        Logger.warn("[VectorLayer] WebGL context limit reached; skipping vector overlay");
        return;
      }
      this._hasSlot = true;

      let glLayer = null;
      try {
        ensureRTLTextPlugin();
        glLayer = this._createVectorLayerFn({
          localIdeographFontFamily: "sans-serif",
          ...restOptions,
          transformRequest,
          style,
        });
        glLayer.addTo(map);
      } catch (err) {
        Logger.warn("[VectorLayer] Failed to initialize MapLibre GL overlay", err);
        safeRemove(glLayer);
        this._hasSlot = false;
        releaseWebGLOverlaySlot();
        return;
      }

      this._glLayer = glLayer;
      this._appliedDarkMode = fetchedDarkMode;

      glLayer.getMaplibreMap?.()?.on?.("error", (ev) => {
        if (ev?.error?.status === 403) {
          refreshMapTilesToken();
        }
      });

      const container = glLayer.getContainer?.();
      if (container) {
        if (opacity != null) container.style.opacity = String(opacity);
        // Default zIndex to 1 (matching Leaflet GridLayer) so overlays sit above the base layer (z-index: 0).
        container.style.zIndex = String(zIndex ?? 1);
      }

      if (this._darkMode !== this._appliedDarkMode && this._config.style.hasDarkVariant) {
        this._updateStyle(this._darkMode, true);
      }
    })();

    return this;
  }

  /**
   * Called by Leaflet when the layer is removed from the map (including via layer control).
   * @returns {this}
   */
  onRemove() {
    this._active = false;
    this._latestRequest++;
    safeRemove(this._glLayer);
    this._glLayer = null;
    if (this._hasSlot) {
      this._hasSlot = false;
      releaseWebGLOverlaySlot();
    }
    this._map = null;
    return this;
  }

  /**
   * Switch light/dark vector style if the layer defines separate variants.
   * @param {boolean} darkMode
   */
  setDarkMode(darkMode) {
    const next = Boolean(darkMode);
    const unchanged = !this._config.style.hasDarkVariant || (next === this._darkMode && Boolean(this._glLayer));
    this._darkMode = next;
    if (!unchanged && this._active && this._glLayer) {
      this._updateStyle(next, false);
    }
  }

  /**
   * Force reload of the current style (e.g. when a templated entity state changes).
   */
  reload() {
    if (this._active && this._glLayer) {
      this._updateStyle(this._darkMode, true);
    }
  }

  /**
   * Clean up the overlay on card teardown.
   */
  cleanup() {
    this.onRemove();
  }

  /**
   * @param {boolean} darkMode
   * @param {boolean} force
   */
  _updateStyle(darkMode, force) {
    if (!force && darkMode === this._appliedDarkMode) {
      return;
    }
    const request = ++this._latestRequest;
    loadStyle(this._config.style.getStyle(darkMode), this._urlResolver)
      .then((style) => {
        if (this._active && this._glLayer && request === this._latestRequest) {
          this._appliedDarkMode = darkMode;
          this._glLayer.getMaplibreMap()?.setStyle(style);
        }
      })
      .catch((err) => {
        Logger.warn("[VectorLayer] Failed to update vector overlay style", err);
      });
  }
}
