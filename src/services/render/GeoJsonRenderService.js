import L from "leaflet";
import GeoJsonLayerConfig from "../../configs/GeoJsonLayerConfig.js";
import Logger from "../../util/Logger.js";
import { decodePolylineToGeoJson } from "../../util/PolylineDecoder.js";
import { hasTemplate } from "../../util/TemplateResolver.js";

/**
 * Service to render GeoJSON layers from Home Assistant entity data
 */
export default class GeoJsonRenderService {
  /** @type {L.Map} */
  map;
  /** @type {object} Home Assistant object */
  hass;
  /** @type {[GeoJsonLayerConfig]} */
  configs = [];
  /** @type {import("../HaUrlResolveService.js").default|null} */
  urlResolver = null;
  /** @type {Map<string, {layer: L.GeoJSON, config: GeoJsonLayerConfig, renderedState?: object, fetched?: boolean, abortController?: AbortController, reloadProxy?: object}>} */
  layers = new Map();

  /**
   * @param {L.Map} map - Leaflet map instance
   * @param {object} hass - Home Assistant object
   * @param {[GeoJsonLayerConfig]} configs - Array of GeoJSON layer configurations
   * @param {import("../HaUrlResolveService.js").default|null} [urlResolver] - Optional URL template resolver
   */
  constructor(map, hass, configs, urlResolver = null) {
    this.map = map;
    this.hass = hass;
    this.configs = configs;
    this.urlResolver = urlResolver;
  }

  /**
   * Initial setup - creates empty layers
   */
  setup() {
    Logger.debug(`[GeoJsonRenderService]: Setting up ${this.configs.length} GeoJSON layers`);

    this.configs.forEach((config, idx) => {
      try {
        // Create an empty GeoJSON layer with styling
        const layer = L.geoJSON(null, {
          style: () => config.getStyle(),
          pointToLayer: (feature, latlng) => {
            return L.circleMarker(latlng, {
              radius: 6,
              ...config.getStyle()
            });
          }
        });

        layer.addTo(this.map);
        const key = `${config.entity || config.url}:${config.attribute || ''}:${idx}`;
        this.layers.set(key, { layer, config });
        Logger.debug(`[GeoJsonRenderService]: Created layer for ${key}`);
      } catch (e) {
        Logger.error(`[GeoJsonRenderService]: Failed to create layer for ${config.entity || config.url}`, e);
      }
    });
  }

  /**
   * Render/update GeoJSON data from entity states or external URLs
   * @param {object} hass - Home Assistant object (optional, uses stored if not provided)
   */
  render(hass) {
    if (hass) this.hass = hass;

    this.layers.forEach((entry, key) => {
      const { layer, config } = entry;
      if (config.url) {
        if (!entry.fetched) {
          entry.fetched = true;
          if (this.urlResolver && !entry.reloadProxy) {
            entry.reloadProxy = {
              setUrl: (resolvedUrl) => this._loadGeoJsonFromUrl(entry, key, resolvedUrl),
            };
            this.urlResolver.registerLayer(entry.reloadProxy, config.url);
          }
          this._loadGeoJsonFromUrl(entry, key);
        }
        return;
      }
      // Home Assistant replaces state objects on change; skip unrelated updates.
      const entityState = this.hass.states[config.entity];
      if (entry.renderedState === entityState) {
        return;
      }
      entry.renderedState = entityState;
      try {
        const geoJsonData = this._getGeoJsonFromEntity(config);

        if (geoJsonData) {
          // Clear existing data and add new
          layer.clearLayers();
          layer.addData(geoJsonData);
          Logger.debug(`[GeoJsonRenderService]: Updated layer for ${key}`);
        } else {
          // No data available, clear the layer
          layer.clearLayers();
        }
      } catch (e) {
        Logger.error(`[GeoJsonRenderService]: Failed to update layer for ${key}`, e);
      }
    });
  }

  async _loadGeoJsonFromUrl(entry, key, resolvedUrlOverride = null) {
    const { layer, config } = entry;
    const targetUrl = resolvedUrlOverride ?? (this.urlResolver ? this.urlResolver.resolveUrl(config.url) : config.url);
    // Avoid fetching an unrendered full Jinja2 template before render_template delivers a URL
    if (!targetUrl || (resolvedUrlOverride == null && this.urlResolver && hasTemplate(targetUrl))) {
      return;
    }
    entry.abortController?.abort();
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    entry.abortController = controller;
    try {
      const response = await fetch(targetUrl, controller ? { signal: controller.signal } : undefined);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching GeoJSON from ${targetUrl}`);
      }
      let data;
      if (config.format === 'polyline' && !config.attribute && typeof response.text === 'function') {
        data = (await response.text()).trim();
      } else {
        data = await response.json();
        if (config.attribute) {
          data = this._getNestedValue(data, config.attribute);
        }
      }
      const geoJsonData = this._normalizeGeoJson(data, config);
      if (geoJsonData && this.layers.has(key)) {
        layer.clearLayers();
        layer.addData(geoJsonData);
        Logger.debug(`[GeoJsonRenderService]: Loaded external GeoJSON layer from ${targetUrl}`);
      }
    } catch (e) {
      if (e?.name !== "AbortError") {
        Logger.error(`[GeoJsonRenderService]: Failed to fetch GeoJSON from ${targetUrl}`, e);
      }
    }
  }

  /**
   * Extract GeoJSON data from a Home Assistant entity
   * @param {GeoJsonLayerConfig} config - Layer configuration
   * @returns {object|null} GeoJSON object or null if not available
   */
  _getGeoJsonFromEntity(config) {
    const entityState = this.hass.states[config.entity];

    if (!entityState) {
      Logger.debug(`[GeoJsonRenderService]: Entity ${config.entity} not found`);
      return null;
    }

    let data;

    if (config.attribute) {
      // Get data from a specific attribute path
      data = this._getNestedValue(entityState.attributes, config.attribute);
    } else {
      // Try common GeoJSON / polyline attributes, then entity state (in polyline mode) or attributes
      data = entityState.attributes?.geojson
        ?? entityState.attributes?.polyline
        ?? entityState.attributes?.summary_polyline
        ?? (config.format === 'polyline' ? entityState.state : entityState.attributes);
    }

    if (!data) {
      Logger.debug(`[GeoJsonRenderService]: No data found for ${config.entity} at attribute ${config.attribute}`);
      return null;
    }

    // Convert to proper GeoJSON format if needed
    return this._normalizeGeoJson(data, config);
  }

  /**
   * Get a nested value from an object using dot notation and array access
   * Supports paths like "routes[0].geometry" or "data.coordinates"
   * @param {object} obj - Object to traverse
   * @param {string} path - Path string
   * @returns {*} Value at path or undefined
   */
  _getNestedValue(obj, path) {
    if (!obj || !path) return undefined;

    // Parse path: handle both dot notation and array brackets
    // "routes[0].geometry" -> ["routes", "0", "geometry"]
    // "[0].geometry" -> ["0", "geometry"]
    const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);

    let current = obj;
    for (const part of parts) {
      if (current === undefined || current === null) {
        return undefined;
      }
      current = current[part];
    }

    return current;
  }

  /**
   * Normalize data to valid GeoJSON format
   * @param {*} data - Raw data that might be GeoJSON or an encoded polyline
   * @param {{ format?: string, precision?: number }} [options]
   * @returns {object|null} Valid GeoJSON object or null
   */
  _normalizeGeoJson(data, options = {}) {
    if (!data) return null;

    const format = options?.format ?? 'auto';
    const precision = options?.precision ?? 5;

    if (format === 'polyline') {
      return decodePolylineToGeoJson(data, precision, { minPoints: 1 });
    }

    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch (e) {
        if (format === 'auto') {
          const decoded = decodePolylineToGeoJson(data, precision, { minPoints: 2 });
          if (decoded) {
            return decoded;
          }
        }
        Logger.debug(`[GeoJsonRenderService]: Failed to parse GeoJSON string`, e);
        return null;
      }
      if (!data) return null;
    }

    // If it's already a valid GeoJSON object
    if (data.type && ['Feature', 'FeatureCollection', 'Point', 'LineString',
        'Polygon', 'MultiPoint', 'MultiLineString', 'MultiPolygon',
        'GeometryCollection'].includes(data.type)) {
      return data;
    }

    // If it has coordinates directly (geometry without type wrapper)
    if (data.coordinates && Array.isArray(data.coordinates)) {
      // Try to infer the geometry type from coordinates structure
      const coords = data.coordinates;
      let type = 'Point';

      if (Array.isArray(coords[0])) {
        if (Array.isArray(coords[0][0])) {
          type = 'Polygon';
        } else {
          type = 'LineString';
        }
      }

      return {
        type: 'Feature',
        geometry: {
          type: type,
          coordinates: coords
        },
        properties: {}
      };
    }

    // If it's an array of coordinates (simple line) or encoded polyline strings
    if (Array.isArray(data) && data.length > 0) {
      // Check if it's an array of [lng, lat] pairs
      if (Array.isArray(data[0]) && data[0].length >= 2 &&
          typeof data[0][0] === 'number') {
        return {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: data
          },
          properties: {}
        };
      }
      if (format === 'auto' && data.every((item) => typeof item === 'string')) {
        const decoded = decodePolylineToGeoJson(data, precision, { minPoints: 2 });
        if (decoded) {
          return decoded;
        }
      }
    }

    Logger.debug(`[GeoJsonRenderService]: Could not normalize data to GeoJSON`, data);
    return null;
  }

  /**
   * Clean up layers when component is disconnected
   */
  cleanup() {
    this.layers.forEach(({ layer, abortController, reloadProxy }) => {
      if (reloadProxy) {
        this.urlResolver?.deregisterLayer?.(reloadProxy);
      }
      abortController?.abort();
      layer.remove();
    });
    this.layers.clear();
  }
}
