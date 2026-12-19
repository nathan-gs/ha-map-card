import L from "leaflet";
import Logger from "../util/Logger.js";
import GeoJsonConfig from "../configs/GeoJsonConfig.js";
import { decodePolylineToGeoJson } from "../util/PolylineDecoder.js";
/** @typedef {import('./Entity').default} Entity */

export default class GeoJson {
  /** @type {GeoJsonConfig} */
  config;
  /** @type {Entity} */
  entity;
  /** @type {L.GeoJSON} */
  geoJsonLayer;
  /** @type {*} */
  _renderedValue;

  /**
   * @param {GeoJsonConfig} config 
   * @param {Entity} entity 
   */
  constructor(config, entity) {
    this.config = config;
    this.entity = entity;
  }

  setup() {
    this.update();
  }

  update() {
    if (!this.config.enabled) {
      return;
    }

    // Always read live hass state. Entity.attributes prefers the latest
    // history timeline entry, which typically only has lat/lng — so once
    // history loads the GeoJSON attribute disappears and the layer is
    // cleared (#204).
    const liveAttrs = this.entity.hass?.states?.[this.entity.id]?.attributes;
    const attrs = liveAttrs ?? this.entity.attributes ?? {};
    const attributeValue = this._getAttributeValue(attrs, this.config.attribute);
    // Home Assistant replaces state objects on change, so the same value
    // means the same data; skip the costly rebuild on unrelated updates.
    if (attributeValue === this._renderedValue) {
      return;
    }
    this._renderedValue = attributeValue;

    try {
      if (this.geoJsonLayer) {
        this.entity.map.removeLayer(this.geoJsonLayer);
        this.geoJsonLayer = null;
      }

      const geoJsonData = this._parseGeoJson(attributeValue);
      if (geoJsonData) {
        this._renderGeoJson(geoJsonData);
      }
    } catch (e) {
      Logger.error(`[GeoJson]: Failed to update GeoJSON for ${this.entity.id}`, e);
    }
  }

  /**
   * Look up an attribute directly or via dot/bracket path (e.g. `map.summary_polyline`).
   * @private
   * @param {object} attrs
   * @param {string} path
   * @returns {*}
   */
  _getAttributeValue(attrs, path) {
    if (!attrs || !path) return undefined;
    if (Object.prototype.hasOwnProperty.call(attrs, path)) {
      return attrs[path];
    }
    const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
    let current = attrs;
    for (const part of parts) {
      if (current === undefined || current === null) {
        return undefined;
      }
      current = current[part];
    }
    return current;
  }

  /**
   * @private
   * @param {*} attributeValue
   * @returns {object|null}
   */
  _parseGeoJson(attributeValue) {
    if (!attributeValue) {
      Logger.debug(`[GeoJson]: No data found in attribute '${this.config.attribute}' for ${this.entity.id}`);
      return null;
    }

    const format = this.config.format ?? 'auto';
    const precision = this.config.precision ?? 5;

    if (format === 'polyline') {
      const decoded = decodePolylineToGeoJson(attributeValue, precision, { minPoints: 1 });
      if (!decoded) {
        Logger.error(`[GeoJson]: Failed to decode polyline from attribute '${this.config.attribute}' for ${this.entity.id}`);
        return null;
      }
      return decoded;
    }

    // If it's a string, try to parse it as JSON first, then fall back to encoded polyline in auto mode
    if (typeof attributeValue === 'string') {
      try {
        return JSON.parse(attributeValue);
      } catch (e) {
        if (format === 'auto') {
          const decoded = decodePolylineToGeoJson(attributeValue, precision, { minPoints: 2 });
          if (decoded) {
            return decoded;
          }
        }
        Logger.error(`[GeoJson]: Failed to parse GeoJSON string from attribute '${this.config.attribute}' for ${this.entity.id}`, e);
        return null;
      }
    }

    // Support an array of encoded polyline strings in auto mode
    if (format === 'auto' && Array.isArray(attributeValue) && attributeValue.length > 0 && attributeValue.every((item) => typeof item === 'string')) {
      const decoded = decodePolylineToGeoJson(attributeValue, precision, { minPoints: 2 });
      if (decoded) {
        return decoded;
      }
    }

    // If it's already an object, use it directly
    if (typeof attributeValue === 'object') {
      return attributeValue;
    }

    Logger.warn(`[GeoJson]: Attribute '${this.config.attribute}' for ${this.entity.id} is not a valid GeoJSON object or string`);
    return null;
  }

  /**
   * @private
   * @param {object} geoJsonData 
   */
  _renderGeoJson(geoJsonData) {
    const style = {
      color: this.config.color,
      weight: this.config.weight,
      opacity: this.config.opacity,
      fillOpacity: this.config.fillOpacity
    };

    this.geoJsonLayer = L.geoJSON(geoJsonData, {
      style: () => style,
      pointToLayer: (feature, latlng) => {
        // For point features, create a circle marker with the configured style
        return L.circleMarker(latlng, {
          radius: 6,
          ...style,
          fillOpacity: 0.8
        });
      },
      onEachFeature: (feature, layer) => {
        // Add tooltip if feature has properties
        if (feature.properties) {
          const tooltipContent = this._createTooltipContent(feature.properties);
          if (tooltipContent) {
            layer.bindTooltip(tooltipContent, { direction: 'top' });
          }
        }

        // Make the layer clickable to show entity popup
        layer.on('click', (e) => {
          this._handleLayerClick(e);
        });
      }
    });

    this.geoJsonLayer.addTo(this.entity.map);
    Logger.debug(`[GeoJson]: Rendered GeoJSON for ${this.entity.id}`);
  }

  /**
   * @private
   * @param {object} properties
   * @returns {string}
   */
  _createTooltipContent(properties) {
    const escapeHtml = (val) => String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    // Create a simple tooltip from properties
    const entries = Object.entries(properties)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => `${escapeHtml(key)}: ${escapeHtml(value)}`)
      .slice(0, 5); // Limit to first 5 properties

    return entries.length > 0 ? entries.join('<br>') : '';
  }

  /**
   * Handle click on GeoJSON layer to show entity popup
   * @private
   * @param {L.LeafletMouseEvent} e
   */
  _handleLayerClick(e) {
    // Stop propagation to prevent map click
    L.DomEvent.stopPropagation(e);

    // Create and dispatch hass-action event to show entity more-info dialog
    const event = new CustomEvent('hass-action', {
      bubbles: true,
      composed: true,
      detail: {
        config: {
          entity: this.entity.id,
          tap_action: this.entity.config.tapAction
        },
        action: 'tap'
      }
    });

    // Dispatch from the map container to ensure it bubbles up to Home Assistant
    this.entity.map.getContainer().dispatchEvent(event);

    Logger.debug(`[GeoJson]: Clicked on GeoJSON for ${this.entity.id}`);
  }
}