
import { DivIcon, LatLng, Map, Marker } from "leaflet";
import Circle from "./Circle.js";
import GeoJson from "./GeoJson.js";
import Logger from "../util/Logger.js"
import EntityConfig from "../configs/EntityConfig.js";
import EntityHistoryManager from "./EntityHistoryManager.js";
import TimelineEntry from "./TimelineEntry.js";
import { hasTemplate, isSimpleTemplate, resolveSimpleTemplate, subscribeRenderTemplate } from "../util/TemplateResolver.js";
import { escapeHtml } from "../util/Html.js";

/**
 * Build an `exportparts` attribute value exposing generic and per-entity CSS
 * shadow parts (`marker`, `picture`, `icon`, `label`, `badge`, plus
 * `<part>-<entity-id>` variants such as `marker-person-alice`).
 * @param {string} entityId
 * @returns {string}
 */
export function exportedMarkerParts(entityId) {
  const suffix = String(entityId ?? "").replace(/[^a-zA-Z0-9_-]/g, "-");
  const base = ["marker", "picture", "icon", "label", "badge"];
  if (!suffix) {
    return base.join(", ");
  }
  return [
    ...base,
    ...base.map((part) => `${part}: ${part}-${suffix}`),
  ].join(", ");
}

export default class Entity {
  /** @type {EntityConfig} */
  config;
  /** 
   * @private 
   * @type {Marker} 
   */
  marker;
  /** 
   * @private 
   * @type {object} 
   */
  hass;
  /** 
   * @private 
   * @type {Map}
   */
  map;
  /**
   * @private 
   * @type {string} 
   */
  _currentTitle;
  /** 
   * @private
   * @type {boolean} 
   */
  darkMode;
  /**
   * @private
   * @type {Circle}
   */
  circle;
  /**
   * @private
   * @type {GeoJson}
   */
  geoJson;
  /**
   * @private
   * @type {EntityHistoryManager}
   */
  historyManager;
  /** 
   * @private 
   * @type {TimelineEntry} 
   */
  currentTimelineEntry;
  /**
   * @private
   * @type {LatLng}
   */
  _currentLatLng;
  /**
   * @private
   * @type {LatLng}
   */
  _lastSetLatLng;
  /**
   * @private
   * @type {string|null}
   */
  _renderedIconTemplate = null;
  /**
   * @private
   * @type {string|null}
   */
  _renderedPictureTemplate = null;
  /**
   * @private
   * @type {Array<() => void>}
   */
  _templateUnsubs = [];
  /**
   * Whether the log already says that there is no position.
   * @private
   * @type {boolean}
   */
  _warnedNoPosition = false;

  constructor(config, hass, map, historyService, dateRangeManager, linkedEntityService, darkMode) {
    this.config = config;
    this.hass = hass;
    this.map = map;
    this.darkMode = darkMode;

    if (this.display == "state" || this.display == "attribute") {
      this._currentTitle = this.title;
    }
    this.circle = new Circle(this.config.circleConfig, this);
    this.geoJson = new GeoJson(this.config.geoJsonConfig, this);
    this.historyManager = new EntityHistoryManager(this, historyService, dateRangeManager, linkedEntityService);
  }

  get id() {
    return this.config.id;
  }

  get display() {
    return this.config.display;
  }



  /** @returns {object} */
  get state() {
    const stateObj = this.hass?.states?.[this.id];
    if (!stateObj) return "";
    return this.hass.formatEntityState(stateObj, this.currentTimelineEntry?.state.s) ?? this.hass.formatEntityState(stateObj);
  }

  /** @returns {{[key: string]: object}} */
  get attributes() {
    return this.currentTimelineEntry?.state.a ?? this.hass.states[this.id]?.attributes ?? {};
  }

  /**
   * The attributes as they are now. `attributes` has those of the latest
   * history entry, once there is one.
   * @private
   * @returns {{[key: string]: object}}
   */
  get _liveAttributes() {
    return this.hass?.states?.[this.id]?.attributes ?? this.attributes;
  }

  /** 
   * @private 
   * @returns {string}
   */
  get picture() {
    // If no configured picture, fallback to entity picture
    const picture = this._resolveConfigTemplate(this.config.picture, this._renderedPictureTemplate)
      ?? this._liveAttributes.entity_picture;
    // Skip if neither found and return null
    return picture ? this.hass.hassUrl(picture) : null;
  }

  /**
   * Resolve a static or templated config value (`icon` / `picture`).
   * Simple `{{ states(...) }}` and `{{ state_attr(...) }}` expressions resolve
   * synchronously from `hass.states`; full Jinja2 templates use their latest
   * `render_template` subscription result.
   * @private
   * @param {string|null|undefined} rawValue
   * @param {string|null} renderedTemplate
   * @returns {string|null}
   */
  _resolveConfigTemplate(rawValue, renderedTemplate) {
    if (!rawValue) {
      return null;
    }
    if (!hasTemplate(rawValue)) {
      return rawValue;
    }
    if (isSimpleTemplate(rawValue)) {
      const resolved = resolveSimpleTemplate(rawValue, this.hass);
      return resolved || null;
    }
    return renderedTemplate || null;
  }

  /** @returns {LatLng} */
  get latLng() {
    if (this.config.fixedX != null && this.config.fixedY != null) {
      return new LatLng(this.config.fixedX, this.config.fixedY);
    }

    if (this._currentLatLng) {
      return this._currentLatLng;
    }

    // Do we have Lng/Lat directly?
    if (this.attributes.latitude != null && this.attributes.longitude != null) {
      return new LatLng(this.attributes.latitude, this.attributes.longitude);
    }

    // Get Lat/Lng of entity. Some entities such as "person" define device_trackers allowing
    // multiple lat/lng sources to be used. This method will call down through these looking for a
    // lat/lng value if none is defined on the parent entity.
    // If any, see if we can get a lng/lat from one instead
    const subTrackerIds = this.attributes.device_trackers ?? []
    for (let t = 0; t < subTrackerIds.length; t++) {
      const entity = this.hass.states[subTrackerIds[t]];
      if (entity?.attributes?.latitude != null && entity.attributes.longitude != null) {
        return new LatLng(entity.attributes.latitude, entity.attributes.longitude);
      }
    }

    if (this._lastSetLatLng) {
      return this._lastSetLatLng;
    }

    if (this.config.fallbackX != null && this.config.fallbackY != null) {
      return new LatLng(this.config.fallbackX, this.config.fallbackY);
    }

    // Asked for several times with every state change in Home Assistant.
    if (!this._warnedNoPosition) {
      this._warnedNoPosition = true;
      Logger.warn("Entity: " + this.id + " has no latitude & longitude; skipping marker");
    }
    return null;
  }

  setup(clusterGroup = null) {
    // Only add marker if GeoJSON is not configured to hide it and we have a
    // position. Missing/unknown coords used to throw here and abort the rest
    // of the card (#91, #173).
    if (!this.config.geoJsonConfig?.hideMarker && this.latLng) {
      this.marker = this.createMapMarker();

      // Bind distance tooltip if configured
      this._bindDistanceTooltip();

      if (clusterGroup) {
        Logger.debug("[Entity] Adding marker for " + this.id + " to cluster group");
        clusterGroup.addLayer(this.marker);
      } else {
        Logger.debug("[Entity] Adding marker for " + this.id + " directly to map");
        this.marker.addTo(this.map);
      }
      // Initialize last set position to prevent immediate update
      this._lastSetLatLng = this.latLng;
      // Track the current place so update() can recreate the pill on zone change
      this._currentPlaceIcon = this.placeIcon;
      this._clusterGroup = clusterGroup;
      this._setupPillZoomListener();
    }
    this._setupTemplateSubscriptions();
    this.historyManager.setup();
    this.circle.setup();
    this.geoJson.setup();
  }

  /**
   * Subscribe to Home Assistant `render_template` for full Jinja2 templates on
   * `icon` and `picture` (simple `states()`/`state_attr()` templates resolve
   * synchronously on demand without a subscription).
   * @private
   */
  _setupTemplateSubscriptions() {
    if (this._templateUnsubs.length > 0) {
      return;
    }
    if (this.config.icon && hasTemplate(this.config.icon) && !isSimpleTemplate(this.config.icon)) {
      const unsub = subscribeRenderTemplate(
        this.hass,
        this.config.icon,
        (result) => {
          this._renderedIconTemplate = result;
          this._syncMarkerIconAndPicture();
        },
        { entity: this.id }
      );
      this._templateUnsubs.push(unsub);
    }
    if (this.config.picture && hasTemplate(this.config.picture) && !isSimpleTemplate(this.config.picture)) {
      const unsub = subscribeRenderTemplate(
        this.hass,
        this.config.picture,
        (result) => {
          this._renderedPictureTemplate = result;
          this._syncMarkerIconAndPicture();
        },
        { entity: this.id }
      );
      this._templateUnsubs.push(unsub);
    }
  }

  /**
   * Compute display-mode-filtered icon and picture values for the marker element.
   * @private
   * @returns {{ icon: string|null|undefined, picture: string|null }}
   */
  _resolveDisplayIconAndPicture() {
    let icon = this.icon;
    let picture = this.picture;
    if (this.display == "icon") {
      picture = null;
    }
    if (this.display == "state" || this.display == "attribute") {
      picture = null;
      icon = null;
    }
    if (this.display == "pill") {
      icon = null;
    }
    return { icon, picture };
  }

  /**
   * Sync live icon/picture values onto the existing marker element in place.
   * @private
   */
  _syncMarkerIconAndPicture() {
    if (!this._markerEl) return;
    const { icon, picture } = this._resolveDisplayIconAndPicture();
    const nextIcon = icon ?? "";
    const nextPicture = picture ?? "";
    if (this._markerEl.icon !== nextIcon) {
      this._markerEl.icon = nextIcon;
    }
    if (this._markerEl.picture !== nextPicture) {
      this._markerEl.picture = nextPicture;
    }
  }

  /**
   * Attach zoomend listener for `display: pill` so callout toggles at `pillCalloutMinZoom`.
   * @private
   */
  _setupPillZoomListener() {
    if (this.display != "pill" || this._onZoomEnd) {
      return;
    }
    this._calloutActive = Boolean(this.placeIcon) && this.map.getZoom() >= this.config.pillCalloutMinZoom;
    this._onZoomEnd = () => {
      if (!this.marker) return;
      const active = Boolean(this.placeIcon) && this.map.getZoom() >= this.config.pillCalloutMinZoom;
      if (active !== this._calloutActive) {
        this._calloutActive = active;
        this._recreateMarker();
      }
    };
    // Wait until Leaflet finishes its initial load before attaching zoomend:
    // _resetView fires zoomend before load, and removing an unmounted marker
    // mid-_resetView aborts load and leaves tiles and markers blank (#231).
    this.map.whenReady(() => {
      if (!this.marker) return;
      this._onZoomEnd();
      this.map.on("zoomend", this._onZoomEnd);
    });
  }

  /**
   * Bind the permanent distance tooltip when `distanceEntity` is configured.
   * @private
   */
  _bindDistanceTooltip() {
    if (!this.config.distanceEntity || !this.marker) return;
    this._lastDistanceText = null;
    this._lastDistanceEntityState = null;
    this.marker.bindTooltip('', {
      permanent: true,
      direction: 'top',
      offset: [0, -this.config.size / 2 - 5],
      className: 'distance-tooltip'
    });
    this.updateDistanceTooltip(this.hass);
  }

  /**
   * Remove and rebuild the marker in place (preserving cluster membership).
   * @private
   * @param {object|null} [clusterGroup]
   */
  _recreateMarker(clusterGroup = this._clusterGroup) {
    if (clusterGroup && clusterGroup.hasLayer?.(this.marker)) {
      clusterGroup.removeLayer(this.marker);
    } else {
      this.marker.remove();
    }
    this.marker = this.createMapMarker();
    this._bindDistanceTooltip();
    if (clusterGroup) {
      clusterGroup.addLayer(this.marker);
    } else {
      this.marker.addTo(this.map);
    }
    this._clusterGroup = clusterGroup;
    this._currentTitle = this.title;
    this._currentPlaceIcon = this.placeIcon;
  }

  /** @param {TimelineEntry} entry */
  react(entry) {
    if (entry.entityId == this.id) {
      this.currentTimelineEntry = entry;
    }
    this._currentLatLng = new LatLng(entry.latitude, entry.longitude);
  }

  get friendlyName() {
    return this.attributes.friendly_name ?? this.id;
  }

  /** @returns {string} */
  get title() {
    // Use custom label if provided
    if (this.config.label) {
      return this.config.label;
    }
    if (this.display == "state") {
      return this.state;
    }
    if (this.display == "attribute") {
      const stateObj = this.hass?.states?.[this.id];
      return stateObj ? this.hass.formatEntityAttributeValue(stateObj, this.config.attribute) : "";
    }
    const title = this.friendlyName;
    if (title.length < 5) {
      return title;
    }
    const regex = /[ _/-]/;
    return title
      .split(regex)
      .map((part) => part[0])
      .join("")
      .substr(0, 3)
      .toUpperCase();
  }

  /** @returns {string} */
  get tooltip() {
    // placeName only resolves in pill mode and when inside a zone.
    const placeName = this.placeName;
    if (placeName) {
      // "<person> is at <place>" - strip a trailing tracker-ish suffix so
      // "Mom Location" reads as "Mom is at Extended Family".
      const who = (this.friendlyName ?? "").replace(/\s+(location|tracker|device|phone|gps)$/i, "");
      return `${who} is at ${placeName}`;
    }
    return this.friendlyName ?? "";
  }

  get icon() {
    return this._resolveConfigTemplate(this.config.icon, this._renderedIconTemplate)
      ?? this._liveAttributes.icon;
  }

  /**
   * Marker rotation in degrees from `heading_attribute` + `heading_offset` (#209),
   * or null when no heading attribute is configured or its value is non-numeric.
   * @returns {number|null}
   */
  get rotation() {
    if (!this.config.headingAttribute) {
      return null;
    }
    const liveAttrs = this.hass?.states?.[this.id]?.attributes;
    const raw = liveAttrs?.[this.config.headingAttribute] ?? this.attributes?.[this.config.headingAttribute];
    if (raw === undefined || raw === null || raw === "") {
      return null;
    }
    const deg = Number(raw);
    return Number.isFinite(deg) ? deg + (this.config.headingOffset ?? 0) : null;
  }

  /**
   * The HA zone state object the entity is currently inside (a "named place"),
   * or null when it isn't in one. Drives the place-pill marker. Matches the
   * entity's RAW state against each zone's friendly_name (case-insensitive);
   * the home zone reports state "home".
   * @returns {object|null}
   */
  get zoneState() {
    const raw = this.hass?.states?.[this.id]?.state;
    if (!raw || ["not_home", "away", "unknown", "unavailable"].includes(raw.toLowerCase())) {
      this._cachedZoneRaw = null;
      this._cachedZoneId = null;
      this._cachedZoneState = null;
      return null;
    }
    const target = raw.toLowerCase();
    // Fast path: reuse the previously matched zone in O(1) instead of scanning all hass.states.
    if (this._cachedZoneRaw === raw && this._cachedZoneId) {
      const cached = this.hass.states[this._cachedZoneId];
      if (cached) {
        if (cached === this._cachedZoneState) {
          return cached;
        }
        const cachedFn = (cached.attributes?.friendly_name ?? "").toLowerCase();
        if ((cachedFn && cachedFn === target) || (target === "home" && this._cachedZoneId === "zone.home")) {
          this._cachedZoneState = cached;
          return cached;
        }
      }
    }
    for (const eid in this.hass.states) {
      if (!eid.startsWith("zone.")) continue;
      const fn = (this.hass.states[eid].attributes?.friendly_name ?? "").toLowerCase();
      if (fn && fn === target) {
        this._cachedZoneRaw = raw;
        this._cachedZoneId = eid;
        this._cachedZoneState = this.hass.states[eid];
        return this._cachedZoneState;
      }
    }
    if (target === "home" && this.hass.states["zone.home"]) {
      this._cachedZoneRaw = raw;
      this._cachedZoneId = "zone.home";
      this._cachedZoneState = this.hass.states["zone.home"];
      return this._cachedZoneState;
    }
    this._cachedZoneRaw = null;
    this._cachedZoneId = null;
    this._cachedZoneState = null;
    return null;
  }

  /** @returns {string|null} mdi icon of the current named place (pill mode only). */
  get placeIcon() {
    if (this.display != "pill") return null;
    const z = this.zoneState;
    return z ? (z.attributes?.icon ?? "mdi:map-marker") : null;
  }

  /** @returns {string|null} friendly_name of the current named place (pill mode only). */
  get placeName() {
    if (this.display != "pill") return null;
    const z = this.zoneState;
    return z ? (z.attributes?.friendly_name ?? null) : null;
  }

  /**
   * Format distance value for display
   * @param {number} meters - Distance in meters
   * @param {string} unit - Unit preference (km, mi, or auto)
   * @returns {string} Formatted distance string
   */
  formatDistance(meters, unit) {
    if (meters === null || meters === undefined || meters === '' || isNaN(meters)) return '';
    const m = parseFloat(meters);
    
    if (unit === 'mi') {
      const miles = m / 1609.344;
      return miles < 0.1 ? Math.round(m * 3.28084) + ' ft' : miles.toFixed(1) + ' mi';
    }
    
    // Default to km/m (metric)
    if (unit === 'km' || unit === 'auto') {
      return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';
    }
    
    // Fallback
    if (m >= 1000) return (m / 1000).toFixed(1) + ' km';
    return Math.round(m) + ' m';
  }

  /**
   * Update the distance tooltip content from linked entity
   * @param {object} hass - Home Assistant object
   */
  updateDistanceTooltip(hass) {
    if (!this.config.distanceEntity || !this.marker) return;
    
    const entity = hass?.states?.[this.config.distanceEntity];
    if (entity === this._lastDistanceEntityState) return;
    this._lastDistanceEntityState = entity;
    if (entity && entity.state) {
      const distance = this.formatDistance(entity.state, this.config.distanceUnit);
      if (distance && distance !== this._lastDistanceText) {
        this._lastDistanceText = distance;
        this.marker.setTooltipContent(distance);
      }
    }
  }

  update(clusterGroup = null) {
    // Entity recovered a position after being unknown/unavailable.
    if (!this.marker && !this.config.geoJsonConfig?.hideMarker && this.latLng) {
      this.marker = this.createMapMarker();
      this._bindDistanceTooltip();
      if (clusterGroup) {
        clusterGroup.addLayer(this.marker);
      } else {
        this.marker.addTo(this.map);
      }
      this._lastSetLatLng = this.latLng;
      this._currentTitle = this.title;
      this._currentPlaceIcon = this.placeIcon;
      this._clusterGroup = clusterGroup;
      this._setupPillZoomListener();
    }

    // Only update marker if it exists (not hidden by GeoJSON config)
    if (this.marker) {
      // Recreate the marker when the display title changes (state/attribute
      // modes) OR when the entity enters/leaves a named place (place-pill).
      let titleChanged = false;
      if (this.display == "state" || this.display == "attribute") {
        const stateObj = this.hass?.states?.[this.id];
        const formatFn = this.display == "state"
          ? this.hass?.formatEntityState
          : this.hass?.formatEntityAttributeValue;
        if (
          stateObj !== this._lastTitleState ||
          this.currentTimelineEntry !== this._lastTitleTimelineEntry ||
          formatFn !== this._lastTitleFormatFn
        ) {
          this._lastTitleState = stateObj;
          this._lastTitleTimelineEntry = this.currentTimelineEntry;
          this._lastTitleFormatFn = formatFn;
          titleChanged = this.title != this._currentTitle;
        }
      }
      const placeIconChanged = this.placeIcon != this._currentPlaceIcon;
      if (titleChanged || placeIconChanged) {
        Logger.debug("[Entity] recreating marker for " + this.id + " (title/place change)");
        this._recreateMarker(clusterGroup);
      }

      if (this._markerEl) {
        if (this.config.badge) {
          const badgeEntityId = this.config.badge.entity;
          const badgeState = badgeEntityId ? this.hass?.states?.[badgeEntityId] : undefined;
          const themes = this.hass?.themes;
          if (!this._markerEl.hass || badgeState !== this._lastBadgeState || themes !== this._lastMarkerThemes) {
            this._lastBadgeState = badgeState;
            this._lastMarkerThemes = themes;
            this._markerEl.hass = this.hass;
          }
        }
        const nextRotation = this.rotation;
        if (this._markerEl.rotation !== nextRotation) {
          this._markerEl.rotation = nextRotation;
        }
        const stateObj = this.hass?.states?.[this.id];
        if (stateObj !== this._lastIconState || hasTemplate(this.config.icon) || hasTemplate(this.config.picture)) {
          this._lastIconState = stateObj;
          this._syncMarkerIconAndPicture();
        }
      }

      this.updateDistanceTooltip(this.hass);
      this.updateMarkerPosition();
    }

    this.historyManager.update();
    this.circle.update();
    this.geoJson.update();
  }

  updateMarkerPosition() {
    if (!this.marker) return;
    const newLatLng = this.latLng;
    if (!newLatLng) return;
    if (this._lastSetLatLng && newLatLng.lat === this._lastSetLatLng.lat && newLatLng.lng === this._lastSetLatLng.lng) {
      return;
    }
    const threshold = this.config.positionUpdateThreshold;
    // Update position only if it has changed significantly (configurable threshold in meters)
    if (!this._lastSetLatLng || this.map.distance(this._lastSetLatLng, newLatLng) > threshold) {
      this.marker.setLatLng(newLatLng);
      this._lastSetLatLng = newLatLng;
    }
  }

  /**
   * @private 
   * @returns {Marker}
   */
  createMapMarker() {
    Logger.debug("[MarkerEntity] Creating marker for " + this.id + " with display mode " + this.display);
    const { icon, picture } = this._resolveDisplayIconAndPicture();

    const extraCssClasses = this.darkMode ? "dark" : "";
    // Pill mode (opt-in via display: pill): zone icon + initials when the entity
    // is in a named place; falls back to the normal initials marker otherwise.
    // placeIcon already returns null unless display === "pill".
    const placeIcon = this.placeIcon;
    // Pill-callout geometry (must match MapCardEntityMarker's pill render): the
    // pill sits up-left of the point with a short leader line down-right to a
    // dot on the exact location, so it doesn't cover what's underneath. The
    // callout only engages at/above pillCalloutMinZoom; zoomed out, the pill
    // centers on the point with no leader (so it isn't obtrusive region-wide).
    const s = this.config.size;
    const pillW = 2 * s + 14;
    const pillH = s + 8;
    const off = Math.round(s * 0.7);
    const boxW = pillW + off;
    const boxH = pillH + off;
    const callout = placeIcon != null && this.map.getZoom() >= this.config.pillCalloutMinZoom;

    const entityMarker = document.createElement("map-card-entity-marker");
    entityMarker.setAttribute("exportparts", exportedMarkerParts(this.id));
    entityMarker.hass = this.hass;
    entityMarker.entityId = this.id;
    entityMarker.title = this.title;
    entityMarker.label = this.config.label ?? "";
    entityMarker.prefix = this.config.prefix;
    entityMarker.suffix = this.config.suffix;
    entityMarker.tooltip = this.tooltip;
    entityMarker.icon = icon ?? "";
    entityMarker.picture = picture ?? "";
    entityMarker.placeIcon = placeIcon ?? "";
    entityMarker.callout = String(callout);
    entityMarker.color = this.config.color;
    if (this.config.css) {
      entityMarker.setAttribute("style", this.config.css);
    }
    entityMarker.size = this.config.size;
    entityMarker.extraCssClasses = extraCssClasses;
    entityMarker.tapAction = this.config.tapAction;
    entityMarker.badge = this.config.badge;
    entityMarker.rotation = this.rotation;
    this._markerEl = entityMarker;
    this._lastBadgeState = this.config.badge?.entity ? this.hass?.states?.[this.config.badge.entity] : undefined;
    this._lastMarkerThemes = this.hass?.themes;

    const marker = new Marker(this.latLng, {
      icon: new DivIcon({
        html: entityMarker,
        iconSize: placeIcon ? (callout ? [boxW, boxH] : [pillW, pillH]) : [s, s],
        iconAnchor: placeIcon ? (callout ? [boxW - 2, boxH - 2] : [pillW / 2, pillH / 2]) : [s / 2, s / 2],
        className: ''
      }),
      zIndexOffset: this.config.zIndexOffset
    });
    // Instant hover label: a Leaflet tooltip opens on mouseover with no delay,
    // unlike the native `title` attribute (which the browser holds ~1s). The
    // distance feature (setup) rebinds a permanent tooltip when configured.
    if (!this.config.distanceEntity) {
      marker.bindTooltip(escapeHtml(this.tooltip), {
        direction: "top",
        offset: [0, -this.config.size / 2 - 4]
      });
    }
    return marker;
  }

  setDarkMode(darkMode) {
    this.darkMode = Boolean(darkMode);
    if (this._markerEl) {
      this._markerEl.extraCssClasses = this.darkMode ? "dark" : "";
    }
  }

  cleanup(clusterGroup = null) {
    this.historyManager.cleanup();

    if (this._templateUnsubs.length > 0) {
      this._templateUnsubs.forEach((unsub) => unsub());
      this._templateUnsubs = [];
    }
    this._renderedIconTemplate = null;
    this._renderedPictureTemplate = null;

    if (this._onZoomEnd) {
      this.map?.off?.("zoomend", this._onZoomEnd);
      this._onZoomEnd = null;
    }

    if (this.marker) {
      if (clusterGroup && clusterGroup.hasLayer(this.marker)) {
        clusterGroup.removeLayer(this.marker);
      } else {
        this.marker.remove();
      }

      this.marker = null;
    }
    this._markerEl = null;

    if (this.circle?.circle) {
      this.circle.circle.remove();
      this.circle.circle = null;
    }

    if (this.geoJson?.geoJsonLayer) {
      this.geoJson.geoJsonLayer.remove();
      this.geoJson.geoJsonLayer = null;
    }
  }
}
