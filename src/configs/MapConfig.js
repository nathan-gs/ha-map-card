import L from 'leaflet';
import EntityConfig from "./EntityConfig.js";
import GeoLocationSourceConfig from "./GeoLocationSourceConfig.js";
import EntityFilterConfig, { hasWildcard } from "./EntityFilterConfig.js";
import PluginConfig from "./PluginConfig.js";
import TileLayerConfig from "./TileLayerConfig.js";
import WmsLayerConfig from "./WmsLayerConfig.js";
import GeoJsonLayerConfig from "./GeoJsonLayerConfig.js";
import VectorStyleConfig from "./VectorStyleConfig.js";
import MapStyleConfig from "./MapStyleConfig.js";
import VectorLayerConfig from "./VectorLayerConfig.js";
import { MAP_MAX_ZOOM } from "../leaflet/BaseLayer.js";
import Logger from "../util/Logger.js";
import Entity from "../models/Entity.js";
import FocusFollowConfig from "./FocusFollowConfig.js";


export default class MapConfig {
  /** @type {string} */
  title;
  focusEntity;
  /** @type {number} */
  x;
  /** @type {number} */
  y;
  /** @type {number} */
  zoom;
  /** @type {boolean} */
  hasExplicitZoom;
  /** @type {number|string} */
  cardSize;
  /** @type {boolean} */
  hasExplicitCardSize;
  /** @type {{ w: number, h: number }|null} */
  aspectRatio;
  /** @type {[EntityConfig]} */
  entities;
  /** @type {[GeoLocationSourceConfig]} */
  geoLocationSources;
  /** @type {EntityFilterConfig} */
  entityFilter;
  /** @type {object} */
  entityDefaults;
  /** @type {[WmsLayerConfig]} */
  wms;
  /** @type {[GeoJsonLayerConfig]} */
  geojson;
  /** @type {[TileLayerConfig]} */
  tileLayers;
  /** @type {[VectorLayerConfig]} */
  vectorLayers;
  /** @type {TileLayerConfig|null} */
  tileLayer;
  /** @type {VectorStyleConfig|null} */
  vectorStyle;
  /** @type {MapStyleConfig|null} */
  mapStyle;
  /** @type {number} */
  effectiveMaxZoom;
  /** @type {boolean} */
  hasExplicitTileLayerAttribution;
  /** @type {[PluginConfig]} */
  plugins;
   /** @type {Date|Entity} */
  historyStart;
  /** @type {Date|Entity} */
  historyEnd;
  /** @type {boolean} */
  historyDateSelection;
  /** @type {string} */
  themeMode;
  /** @type {object} */
  mapOptions;
  /** @type {FocusFollowConfig} */
  focusFollow;
  /** @type {boolean} */
  clusterMarkers;
  /** @type {boolean} */
  spreadMarkers;
  /** @type {boolean} */
  focusHistoryToggle;
  /** @type {boolean} */
  layerControl;
  /** @type {{ metric: boolean|null, imperial: boolean|null, maxWidth: number, position: string }|null} */
  scaleRuler;
  /** @type {Array<object>} */
  conditions;

  /** @type {boolean} */
  debug = false;

  constructor(inputConfig) {
    this.title = inputConfig.title;
    this.focusEntity = inputConfig.focus_entity;
    this.focusFollow = new FocusFollowConfig(inputConfig.focus_follow, inputConfig.focus_follow_pause, inputConfig.focus_include_history, inputConfig.focus_radius);
    this.x = inputConfig.x;
    this.y = inputConfig.y;
    this.hasExplicitZoom = inputConfig.zoom != null;
    this.zoom = this._setConfigWithDefault(inputConfig.zoom, 12);
    this.hasExplicitCardSize = inputConfig.card_size != null;
    this.cardSize = this._setConfigWithDefault(inputConfig.card_size, 5);
    this.aspectRatio = MapConfig.parseAspectRatio(inputConfig.aspect_ratio);
    this.mapOptions = this._normalizeMapOptions(this._setConfigWithDefault(inputConfig.map_options, {}));

    // Get theme mode.
    this.themeMode = ['dark', 'light', 'auto'].includes(inputConfig.theme_mode) ? inputConfig.theme_mode : 'auto';

    // Enable marker clustering (default: false)
    this.clusterMarkers = this._setConfigWithDefault(inputConfig.cluster_markers, false);
    // Draw markers that share a spot apart, with leader lines (default: false).
    // Clustering takes precedence while it is on.
    this.spreadMarkers = Boolean(inputConfig.spread_markers);
    this.layerControl = Boolean(inputConfig.layer_control);
    this.scaleRuler = this._normalizeScaleRuler(inputConfig.scale_ruler);
    this.conditions = Array.isArray(inputConfig.conditions)
      ? inputConfig.conditions
      : (inputConfig.conditions ? [inputConfig.conditions] : []);

    // Show a button that switches whether the fit includes history (default: false)
    this.focusHistoryToggle = Boolean(inputConfig.focus_history_toggle);

    // Enable debug messaging.
    // Card is quite chatty with this enabled.
    if (inputConfig.debug){
      Logger.enableDebug();
    }

    // Default historyStart/historyEnd can be set at the top level.
    // Entities can override these dates on an individual basis.
    //
    // If historyDateSelection is true, this replaces top level date functionality (and any entities that don't provide their own dates will also use this)
    this.historyDateSelection = inputConfig.history_date_selection ? true : false;
    if (this.historyDateSelection) {
      this.historyStart = null;
      this.historyEnd = null;
    } else {
        // Pass as is.
        this.historyStart = inputConfig.history_start ?? null;
        this.historyEnd = inputConfig.history_end ?? "now";
    }

    this.historyColorGradient = inputConfig.history_color_gradient ?? null;

    this.entityDefaults = {
      historyStart: this.historyStart,
      historyEnd: this.historyEnd,
      historyColorGradient: this.historyColorGradient,
      // Is the date range manager enabled
      dateRangeManagerEnabled: (!!this.historyDateSelection)
    };

    const rawEntities = inputConfig["entities"] ? inputConfig.entities : [];
    const literalEntities = [];
    const wildcardEntities = [];
    rawEntities.forEach((ent) => {
      const id = (typeof ent === "string" || ent instanceof String) ? String(ent) : ent?.entity;
      if (hasWildcard(id)) {
        wildcardEntities.push(ent);
      } else {
        literalEntities.push(ent);
      }
    });

    this.entities = MapConfig.firstPerEntity(literalEntities).map((ent) => {
      // Pass historyStart/ historyEnd defaults down to entity
      return new EntityConfig(ent, this.entityDefaults);
    });

    const rawGeoLocationSources = this._setConfigWithDefault(inputConfig.geo_location_sources, []);
    this.geoLocationSources = (Array.isArray(rawGeoLocationSources) ? rawGeoLocationSources : [rawGeoLocationSources]).map(
      (source) => new GeoLocationSourceConfig(source)
    );

    this.entityFilter = new EntityFilterConfig(inputConfig.filter, wildcardEntities);


    // Allow as none array
    const wms = this._setConfigWithDefault(inputConfig.wms, []);
    this.wms = (this._setConfigWithDefault(Array.isArray(wms) ? wms : [wms], [])).map((wms) => {
      return new WmsLayerConfig(wms.url, wms.options, wms.history, null, wms.name, wms.visible, wms.button, wms.dark_mode_filter, this.historyStart);
    });

    // GeoJSON layers from Home Assistant entity attributes
    const geojson = this._setConfigWithDefault(inputConfig.geojson, []);
    this.geojson = (this._setConfigWithDefault(Array.isArray(geojson) ? geojson : [geojson], [])).map((gj) => {
      return new GeoJsonLayerConfig(gj);
    });

    // Leaflet's TileLayer defaults maxZoom to 18, which hides tiles whenever the
    // map zooms past 18 (#155). Align maxZoom across the map, vector base layer,
    // and tile layers: honor explicit map_options.maxZoom or tile_layer_options.maxZoom,
    // otherwise default to at least 20 (matching HA's built-in map) or higher when
    // zoom asks for it. Default OSM sets maxNativeZoom: 19 so overzooming upscales.
    const rawTileLayerOptions = this._setConfigWithDefault(inputConfig.tile_layer_options, {});
    const explicitMaxZoom = this.mapOptions.maxZoom ?? rawTileLayerOptions.maxZoom;
    const effectiveMaxZoom = explicitMaxZoom != null
      ? explicitMaxZoom
      : Math.max(this.zoom ?? 0, MAP_MAX_ZOOM);
    this.effectiveMaxZoom = effectiveMaxZoom;

    // Allow as none array
    const tile_layers = this._setConfigWithDefault(inputConfig.tile_layers, []);
    this.tileLayers = (this._setConfigWithDefault(Array.isArray(tile_layers) ? tile_layers : [tile_layers], [])).map((tile) => {
      const options = { maxZoom: effectiveMaxZoom, ...(tile.options ?? {}) };
      return new TileLayerConfig(tile.url, options, tile.history, null, tile.name, tile.visible, tile.button, tile.dark_mode_filter, this.historyStart);
    });

    // Vector (MapLibre GL / MVT) overlay layers, allow single object or array
    const vector_layers = this._setConfigWithDefault(inputConfig.vector_layers, []);
    this.vectorLayers = (this._setConfigWithDefault(Array.isArray(vector_layers) ? vector_layers : [vector_layers], [])).map((vec) => {
      return new VectorLayerConfig(vec);
    });

    // Allow as none array
    const plugins = this._setConfigWithDefault(inputConfig.plugins, []);
    this.plugins = (this._setConfigWithDefault(Array.isArray(plugins) ? plugins : [plugins], [])).map((plugin) => {
      return new PluginConfig(plugin.hacs, plugin.url, plugin.name, plugin.options);
    });

    const isDefaultOsm = inputConfig.tile_layer_url == null;
    this.hasExplicitTileLayerAttribution = inputConfig.tile_layer_attribution != null;
    const tileLayerUrl = this._setConfigWithDefault(inputConfig.tile_layer_url, "https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    const tileLayerDefaults = {
      maxZoom: effectiveMaxZoom,
      ...(isDefaultOsm ? { maxNativeZoom: 19 } : {}),
    };
    this.tileLayer = tileLayerUrl
      ? new TileLayerConfig(
          tileLayerUrl,
          { ...tileLayerDefaults, ...rawTileLayerOptions },
          null, // Default layer doesn't pass history by default.
          this._setConfigWithDefault(inputConfig.tile_layer_attribution, '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>')
        )
      : null;

    if (inputConfig.vector_style !== undefined) {
      this.vectorStyle = (inputConfig.vector_style === false || inputConfig.vector_style === null || inputConfig.vector_style === "")
        ? null
        : new VectorStyleConfig(inputConfig.vector_style);
    } else if (inputConfig.tile_layer_url != null || this.mapOptions?.crs === L.CRS.Simple) {
      this.vectorStyle = null;
    } else {
      this.vectorStyle = new VectorStyleConfig("ha");
    }
    this.mapStyle = (inputConfig.map_style !== undefined && inputConfig.map_style !== null && inputConfig.map_style !== "")
      ? new MapStyleConfig(inputConfig.map_style)
      : null;
    if(!(Number.isFinite(this.x) && Number.isFinite(this.y)) && this.focusEntity == null && this.entities.length == 0 && this.geoLocationSources.length == 0 && !this.entityFilter.hasRules) {
      throw new Error("We need a map latitude & longitude; set at least [x, y], a focus_entity or have at least 1 entities defined.");
    }
    Logger.debug(`[MapConfig]: created with title: ${this.title}, focusEntity: ${this.focusEntity}, x: ${this.x}, y: ${this.y}, zoom: ${this.zoom}, cardSize: ${this.cardSize}, entities: ${this.entities.map(e => e.id)}, wms: ${this.wms.map(l => l.url)}, tileLayers: ${this.tileLayers.map(l => l.url)}, plugins: ${this.plugins.map(p => p.name)}, historyStart: ${this.historyStart}, historyEnd: ${this.historyEnd}, historyDateSelection: ${this.historyDateSelection}, themeMode: ${this.themeMode}, mapOptions: ${this.mapOptions}, focusFollow: ${this.focusFollow}`);
  }

  _setConfigWithDefault(input, d = null) {
    if (input === undefined || input === null) {
      if (d == null) {
        throw new Error("Missing key ");
      }
      return d;
    } else {
      return input;
    }
  }

  _normalizeMapOptions(mapOptions) {
    if (mapOptions?.crs === 'simple') {
      return {
        ...mapOptions,
        crs: L.CRS.Simple,
      };
    }

    return mapOptions;
  }

  _normalizeScaleRuler(scaleRuler) {
    if (!scaleRuler) {
      return null;
    }
    const validPositions = ["bottomleft", "bottomright", "topleft", "topright"];
    if (scaleRuler === true) {
      return { metric: null, imperial: null, maxWidth: 100, position: "bottomleft" };
    }
    if (typeof scaleRuler === "object") {
      const position = validPositions.includes(scaleRuler.position) ? scaleRuler.position : "bottomleft";
      const parsedMaxWidth = Number(scaleRuler.max_width ?? scaleRuler.maxWidth);
      const maxWidth = Number.isFinite(parsedMaxWidth) && parsedMaxWidth > 0 ? parsedMaxWidth : 100;
      return {
        metric: typeof scaleRuler.metric === "boolean" ? scaleRuler.metric : null,
        imperial: typeof scaleRuler.imperial === "boolean" ? scaleRuler.imperial : null,
        maxWidth,
        position,
      };
    }
    return null;
  }

  /** @returns {boolean} if there is a title */
  get hasTitle() {
    return this.title != null;
  }

  /** @returns {boolean} if card_size is set to 'auto' (square aspect ratio) */
  get isAutoSize() {
    return this.cardSize === 'auto';
  }

  /** @returns {string|null} CSS aspect-ratio value (e.g. "16 / 9") when configured */
  get aspectRatioCss() {
    if (!this.aspectRatio) {
      return null;
    }
    return `${this.aspectRatio.w} / ${this.aspectRatio.h}`;
  }

  /**
   * Parse an aspect_ratio config string/number (e.g. "16:9", "16/9", "4x3", "50%", 1.5).
   * Matches Home Assistant's parseAspectRatio semantics ("50%" -> height is 50% of width).
   * @param {string|number|null|undefined} input
   * @returns {{ w: number, h: number }|null}
   */
  static parseAspectRatio(input) {
    if (input === null || input === undefined || input === "") {
      return null;
    }
    if (typeof input === "number") {
      return Number.isFinite(input) && input > 0 ? { w: input, h: 1 } : null;
    }
    if (typeof input !== "string") {
      return null;
    }
    const trimmed = input.trim();
    if (!trimmed) {
      return null;
    }
    if (trimmed.endsWith("%")) {
      const pct = Number(trimmed.slice(0, -1).trim());
      return Number.isFinite(pct) && pct > 0 ? { w: 100, h: pct } : null;
    }
    const match = trimmed.match(/^([0-9.]+)\s*[:/xX]\s*([0-9.]+)$/);
    if (match) {
      const w = Number(match[1]);
      const h = Number(match[2]);
      return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? { w, h } : null;
    }
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) && numeric > 0 ? { w: numeric, h: 1 } : null;
  }

  /** @returns {number} the map height */
  get mapHeight() {
    if (this.isAutoSize) {
      return 0;
    }
    if (this.hasTitle) {
      return (this.cardSize * 50) + 20 - 76 - 2;
    } else {
      return (this.cardSize * 50) + 20;
    }
  }

  /** @returns {[EntityConfig]} */
  get entitiesWithShowPath() {
    return this.entities.filter((ent) => ent.showPath);
  }

  /**
   * One entry per entity: the FIRST entry for an entity id wins, later ones
   * are dropped.
   *
   * An entity listed more than once would otherwise become one marker per
   * entry, all at the same point: a permanent cluster, with each entry's
   * options (a colour, say) drawn on its own copy. auto-entities makes this
   * easy to hit, because it does not deduplicate by default: an entity
   * matching several include rules arrives once per rule. Rule order is how a
   * dashboard says which options apply, so the first entry is kept. Entries
   * without an entity id are passed through untouched.
   * @param {Array} entries entity entries as written
   * @returns {Array}
   */
  static firstPerEntity(entries) {
    const seen = new Set();
    return entries.filter((ent) => {
      const id = (typeof ent === "string" || ent instanceof String) ? String(ent) : ent?.entity;
      if (typeof id !== "string" || id === "") return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

}
