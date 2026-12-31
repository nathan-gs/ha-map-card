import L from 'leaflet';
import TimelineEntry from './TimelineEntry';
import { Polyline, CircleMarker } from 'leaflet';
import { escapeHtml } from '../util/Html';
/** @typedef {import('../util/ColorGradient').default} ColorGradient */

// Gradual opacity / color gradient is drawn in this many steps, one polyline
// each, so a long trail stays a handful of SVG paths instead of one per segment.
const GRADIENT_STEPS = 20;

export default class EntityHistory {

  /** @type {string} */
  entityId;
  /** @type {string} */
  entityTitle;
  /** @type {[TimelineEntry]} */
  entries = [];
  /** @type {string} */
  color;
  /** @type {number} */
  gradualOpacity;
  /** @type {[Polyline]} */
  lines = [];
  /** @type {[CircleMarker]} */
  dots = [];
  /** @type {WeakMap<TimelineEntry, CircleMarker>} */
  _dotsByEntry = new WeakMap();
  showDots = true;
  showLines = true;
  weight = 3;
  needRerender = false;
  /** @type {string|undefined} */
  timeZone;
  /** @type {ColorGradient|null} */
  colorGradient;

  constructor(entityId, entityTitle, color, gradualOpacity, showDots, showLines, timeZone = undefined, colorGradient = null) {
    this.entityId = entityId;
    this.entityTitle = entityTitle;
    this.color = color;
    this.gradualOpacity = gradualOpacity;
    this.showDots = showDots;
    this.showLines = showLines;
    this.timeZone = timeZone;
    this.colorGradient = colorGradient ?? null;
  }

  /** @param {TimelineEntry} entry  */
  react(entry) {
    // History arrives grouped per source entity (the person and each of its
    // device_trackers), so arrival order is not chronological. Insert in
    // timestamp order, otherwise a segment joins the end of one source's
    // track to the start of the next (#158).
    let low = 0;
    let high = this.entries.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.entries[mid].timestamp <= entry.timestamp) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    this.entries.splice(low, 0, entry);
    this.needRerender = true;
  };

  /** @param {number} weight line width in pixels */
  setWeight(weight) {
    if (weight === this.weight) {
      return;
    }
    this.weight = weight;
    this.lines.forEach((line) => line.setStyle({ weight }));
  }

  /**
   * Updates existing layers in place.
   * @returns {[(Polyline|CircleMarker)]} newly created layers, to be added to the map
   */
  update() {
    if(this.needRerender == false || this.entries.length == 0) {
      return [];
    }

    const segments = this.entries.length - 1;
    const hasGradient = Boolean(this.colorGradient);
    const steps = Math.min((this.gradualOpacity || hasGradient) ? GRADIENT_STEPS : 1, segments);
    const opacity = (step) => !this.gradualOpacity
      ? undefined
      : steps > 1
        ? 1 - this.gradualOpacity + this.gradualOpacity * step / (steps - 1)
        : 1;
    const minMs = this.entries[0].timestamp.getTime();
    const maxMs = this.entries[this.entries.length - 1].timestamp.getTime();
    const colorForTimestamp = (ts) => hasGradient
      ? this.colorGradient.getColorForTimestamp(ts, minMs, maxMs, this.timeZone)
      : this.color;
    const latlngs = this.entries.map((entry) => [entry.latitude, entry.longitude]);
    const created = [];

    if (this.showDots) {
      const dateOptions = this.timeZone ? { timeZone: this.timeZone } : undefined;
      for (let i = 0; i < segments; i++) {
        const entry = this.entries[i];
        const o = opacity(Math.floor(i * steps / segments));
        const c = colorForTimestamp(entry.timestamp);
        let dot = this._dotsByEntry.get(entry);
        if (!dot) {
          dot = L.circleMarker(latlngs[i],
            {
              radius: 3,
              color: c,
              opacity: o,
              fillOpacity: o,
              interactive: true,
            }
          ).bindTooltip(`${escapeHtml(this.entityTitle)} ${entry.timestamp.toLocaleString(undefined, dateOptions)}`, {direction: 'top'});
          this._dotsByEntry.set(entry, dot);
          created.push(dot);
        } else {
          const styleUpdate = {};
          if (o !== undefined && dot.options.opacity !== o) {
            styleUpdate.opacity = o;
            styleUpdate.fillOpacity = o;
          }
          if (dot.options.color !== c) {
            styleUpdate.color = c;
          }
          if (Object.keys(styleUpdate).length > 0) {
            dot.setStyle(styleUpdate);
          }
        }
        this.dots[i] = dot;
      }
    }

    if (this.showLines) {
      for (let step = 0; step < steps; step++) {
        const startIdx = Math.floor(step * segments / steps);
        const endIdx = Math.floor((step + 1) * segments / steps);
        const points = latlngs.slice(startIdx, endIdx + 1);
        const o = opacity(step);
        const midMs = (this.entries[startIdx].timestamp.getTime() + this.entries[endIdx].timestamp.getTime()) / 2;
        const c = colorForTimestamp(new Date(midMs));
        if (!this.lines[step]) {
          this.lines[step] = L.polyline(points, {
            color: c,
            opacity: o,
            weight: this.weight,
            interactive: false,
            // Round caps from adjacent segments stack on the shared vertex
            // and make joints darker than the segments (#164).
            lineCap: 'butt',
          });
          created.push(this.lines[step]);
        } else {
          this.lines[step].setLatLngs(points);
          const styleUpdate = {};
          if (o !== undefined && this.lines[step].options.opacity !== o) {
            styleUpdate.opacity = o;
          }
          if (this.lines[step].options.color !== c) {
            styleUpdate.color = c;
          }
          if (Object.keys(styleUpdate).length > 0) {
            this.lines[step].setStyle(styleUpdate);
          }
        }
      }
    }

    this.needRerender = false;
    return created;
  }

}