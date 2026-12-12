import { Circle as LeafletCircle } from 'leaflet';
import CircleConfig from '../configs/CircleConfig';
import Logger from '../util/Logger';
/** @typedef {import('./Entity').default} Entity */

export default class Circle {

  /** @type {CircleConfig} */
  config;
  /** @type {LeafletCircle} */
  circle;
  /** @type {Entity} */
  entity;

  constructor(config, entity) {
    this.config = config;
    this.entity = entity;
  }

  get radius() {
    if(this.config.source == "config") {
      return this.config.radius ?? 0;
    }
    const attributes = this.entity.attributes;
    if(this.config.source == "attribute") {
      return attributes[this.config.attribute] ?? 0;
    }
    if(attributes.gps_accuracy) {
      return attributes.gps_accuracy;
    }
    if(attributes.radius) {
      return attributes.radius;
    }
    if(this.config.radius > 0) {
      return this.config.radius;
    }
    return 0;
  }

  radiusLog() {
    if(Logger.isDebugEnabled()) {
      if(this.config.source == "config") {
        Logger.debug(`[Circle]: for ${this.entity.id}, using config, resulting in: ${this.config.radius}`);
        return;
      }
      const attributes = this.entity.attributes;
      if(this.config.source == "attribute") {
        Logger.debug(`[Circle]: for ${this.entity.id}, using attribute (${this.config.attribute}), resulting in: ${attributes[this.config.attribute]}`);
        return;
      }
      if(attributes.gps_accuracy) {
        Logger.debug(`[Circle]: for ${this.entity.id}, using auto, with gps_accuracy, resulting in: ${attributes.gps_accuracy}`);
        return;
      }
      if(attributes.radius) {
        Logger.debug(`[Circle]: for ${this.entity.id}, using auto, with radius, resulting in: ${attributes.radius}`);
        return;
      }
      if(this.config.radius > 0) {
        Logger.debug(`[Circle]: for ${this.entity.id}, using auto, with a radius defined in config, resulting in: ${this.config.radius}`);
        return;
      }
      Logger.debug(`[Circle]: No radius, falling back to 0`);
    }
  }

  setup() {
    const position = this.config.enabled ? this.entity.latLng : null;
    if (position && !this.circle) {
      this.radiusLog();
      try {
        const radius = this.radius;
        this.circle = new LeafletCircle(position, {
          radius,
          color: this.config.color,
          fillOpacity: this.config.fillOpacity
        });
        this._lastLat = position.lat ?? position[0];
        this._lastLng = position.lng ?? position[1];
        this._lastRadius = radius;
        this.circle.addTo(this.entity.map);
      } catch (e) {
        Logger.error("[Circle]: " + this.entity.config.id + " skipped due to issue", e);
      }
    }
  }

  update() {
    if (!this.circle) {
      this.setup();
      return;
    }
    // A Leaflet circle with a null center breaks the shared renderer on pan/zoom.
    const position = this.entity.latLng;
    if (position) {
      const lat = position.lat ?? position[0];
      const lng = position.lng ?? position[1];
      if (lat !== this._lastLat || lng !== this._lastLng) {
        this.circle.setLatLng(position);
        this._lastLat = lat;
        this._lastLng = lng;
      }
      const radius = this.radius;
      if (radius !== this._lastRadius) {
        this.circle.setRadius(radius);
        this._lastRadius = radius;
      }
    }
  }
}