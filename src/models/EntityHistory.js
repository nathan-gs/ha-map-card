import L from 'leaflet';
import TimelineEntry from './TimelineEntry';
import { Polyline, CircleMarker } from 'leaflet';

// Gradual opacity is drawn in this many steps, one polyline each, so a long
// trail stays a handful of SVG paths instead of one per segment.
const OPACITY_STEPS = 20;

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
  needRerender = false;
  /** @type {string|undefined} */
  timeZone;

  constructor(entityId, entityTitle, color, gradualOpacity, showDots, showLines, timeZone = undefined) {
    this.entityId = entityId;
    this.entityTitle = entityTitle;
    this.color = color;
    this.gradualOpacity = gradualOpacity;
    this.showDots = showDots;
    this.showLines = showLines;
    this.timeZone = timeZone;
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

  /**
   * Updates existing layers in place.
   * @returns {[(Polyline|CircleMarker)]} newly created layers, to be added to the map
   */
  update() {
    if(this.needRerender == false || this.entries.length == 0) {
      return [];
    }

    const segments = this.entries.length - 1;
    const steps = Math.min(this.gradualOpacity ? OPACITY_STEPS : 1, segments);
    const opacity = (step) => !this.gradualOpacity
      ? undefined
      : steps > 1
        ? 1 - this.gradualOpacity + this.gradualOpacity * step / (steps - 1)
        : 1;
    const latlngs = this.entries.map((entry) => [entry.latitude, entry.longitude]);
    const created = [];

    if (this.showDots) {
      const dateOptions = this.timeZone ? { timeZone: this.timeZone } : undefined;
      for (let i = 0; i < segments; i++) {
        const entry = this.entries[i];
        const o = opacity(Math.floor(i * steps / segments));
        let dot = this._dotsByEntry.get(entry);
        if (!dot) {
          dot = L.circleMarker(latlngs[i],
            {
              radius: 3,
              color: this.color,
              opacity: o,
              fillOpacity: o,
              interactive: true,
            }
          ).bindTooltip(`${this.entityTitle} ${entry.timestamp.toLocaleString(undefined, dateOptions)}`, {direction: 'top'});
          this._dotsByEntry.set(entry, dot);
          created.push(dot);
        } else if (o !== undefined && dot.options.opacity !== o) {
          dot.setStyle({ opacity: o, fillOpacity: o });
        }
        this.dots[i] = dot;
      }
    }

    if (this.showLines) {
      for (let step = 0; step < steps; step++) {
        const points = latlngs.slice(Math.floor(step * segments / steps), Math.floor((step + 1) * segments / steps) + 1);
        const o = opacity(step);
        if (!this.lines[step]) {
          this.lines[step] = L.polyline(points, {
            color: this.color,
            opacity: o,
            interactive: false,
            // Round caps from adjacent segments stack on the shared vertex
            // and make joints darker than the segments (#164).
            lineCap: 'butt',
          });
          created.push(this.lines[step]);
        } else {
          this.lines[step].setLatLngs(points);
          if (o !== undefined && this.lines[step].options.opacity !== o) {
            this.lines[step].setStyle({ opacity: o });
          }
        }
      }
    }

    this.needRerender = false;
    return created;
  }

}