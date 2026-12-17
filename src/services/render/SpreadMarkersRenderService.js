import L from "leaflet";
import Logger from "../../util/Logger";

/**
 * Work out where to draw markers that would overlap, so each one can be seen.
 *
 * Markers whose icons touch at the current zoom form a group (overlap is
 * transitive). Each group of two or more is laid out on a ring around the
 * group's centre, wide enough that neighbours on the ring don't touch.
 *
 * Pure function of screen positions, so it can be tested without a map.
 * @param {{key: string, x: number, y: number, size: number}[]} items Marker centres in layer pixels.
 * @param {{gap?: number}} [options] Space in pixels between neighbouring markers on a ring.
 * @returns {Map<string, {dx: number, dy: number}>} Pixel offsets for the markers that move.
 */
export function spreadLayout(items, options = {}) {
  const gap = options.gap ?? 12;
  const parent = items.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < (a.size + b.size) / 2) {
        parent[find(i)] = find(j);
      }
    }
  }

  const groups = new Map();
  items.forEach((item, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(item);
  });

  const offsets = new Map();
  groups.forEach((members) => {
    const n = members.length;
    if (n < 2) return;
    const cx = members.reduce((sum, m) => sum + m.x, 0) / n;
    const cy = members.reduce((sum, m) => sum + m.y, 0) / n;
    const maxSize = Math.max(...members.map((m) => m.size));
    // Chord between neighbours on the ring must fit one marker plus the gap;
    // never closer than a marker and a quarter from the centre, so the leader lines show.
    const radius = Math.max(maxSize * 1.25, (maxSize + gap) / (2 * Math.sin(Math.PI / n)));
    // Keep each marker on the side of the group it really lies on, where it can;
    // members at the same spot keep their configured order, starting at the top.
    const ordered = members
      .map((m, idx) => ({ m, idx, angle: Math.hypot(m.x - cx, m.y - cy) > 0.5 ? Math.atan2(m.y - cy, m.x - cx) : null }))
      .sort((p, q) => (p.angle ?? -Infinity) - (q.angle ?? -Infinity) || p.idx - q.idx);
    const start = ordered[0].angle ?? -Math.PI / 2;
    ordered.forEach(({ m }, k) => {
      const theta = start + (2 * Math.PI * k) / n;
      offsets.set(m.key, {
        dx: cx + radius * Math.cos(theta) - m.x,
        dy: cy + radius * Math.sin(theta) - m.y,
      });
    });
  });
  return offsets;
}

/**
 * spread_markers: draws markers that share a spot apart from each other, on a
 * ring around it, each with a slim leader line to a dot at its real position.
 * Only how the markers are drawn changes: their positions, the fit and the
 * history trails all keep using the real coordinates. The layout is redone
 * after every render and zoom, so markers come back together once they no
 * longer overlap. Clustering takes precedence while it is on.
 */
export default class SpreadMarkersRenderService {
  /** @type {L.Map} */
  map;
  /** @type {() => {id: string, marker: L.Marker|null, latLng: L.LatLng|null, config: object}[]} */
  getEntities;
  /** @type {() => boolean} */
  isEnabled;
  /** @type {L.LayerGroup|null} */
  leaderLayer = null;
  /** @type {Set<HTMLElement>} */
  _shifted = new Set();

  constructor(map, getEntities, isEnabled) {
    this.map = map;
    this.getEntities = getEntities;
    this.isEnabled = isEnabled;
    this._onZoomEnd = () => this.update();
  }

  setup() {
    this.leaderLayer = L.layerGroup().addTo(this.map);
    this.map.on("zoomend viewreset", this._onZoomEnd);
  }

  update() {
    if (!this.map || !this.leaderLayer) return;
    this.leaderLayer.clearLayers();
    const shifted = new Set();

    if (this.isEnabled()) {
      const placed = this.getEntities()
        .filter((e) => e.marker && e.latLng && this.map.hasLayer(e.marker) && e.marker.getElement?.())
        .map((e) => {
          const p = this.map.latLngToLayerPoint(e.latLng);
          return { entity: e, item: { key: e.id, x: p.x, y: p.y, size: e.config?.size ?? 48 } };
        });
      const offsets = spreadLayout(placed.map((p) => p.item));

      placed.forEach(({ entity, item }) => {
        const offset = offsets.get(item.key);
        if (!offset) return;
        const el = entity.marker.getElement();
        // CSS `translate` composes with the transform Leaflet uses to position
        // the icon, so Leaflet's own updates never undo it.
        el.style.translate = `${offset.dx}px ${offset.dy}px`;
        shifted.add(el);
        const shownAt = this.map.layerPointToLatLng(L.point(item.x + offset.dx, item.y + offset.dy));
        const color = entity.config?.color || "var(--primary-color)";
        L.polyline([entity.latLng, shownAt], {
          color, weight: 1.5, opacity: 0.9, interactive: false, className: "spread-leader",
        }).addTo(this.leaderLayer);
        L.circleMarker(entity.latLng, {
          radius: 3, color, weight: 1, fillColor: color, fillOpacity: 1, interactive: false, className: "spread-dot",
        }).addTo(this.leaderLayer);
      });
    }

    // Put back markers that no longer need to move.
    this._shifted.forEach((el) => {
      if (!shifted.has(el)) el.style.translate = "";
    });
    this._shifted = shifted;
    Logger.debug(`[SpreadMarkersRenderService] spread ${shifted.size} markers`);
  }

  cleanup() {
    this.map?.off("zoomend viewreset", this._onZoomEnd);
    this._shifted.forEach((el) => { el.style.translate = ""; });
    this._shifted = new Set();
    this.leaderLayer?.remove();
    this.leaderLayer = null;
  }
}
