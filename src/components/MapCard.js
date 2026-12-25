
import L from 'leaflet';
import { LitElement, html, css, nothing } from "lit";
import MapConfig from "../configs/MapConfig.js"
import { hasWildcard } from "../configs/EntityFilterConfig.js";
import HaHistoryService from "../services/HaHistoryService.js"
import HaDateRangeService from "../services/HaDateRangeService.js"
import HaLinkedEntityService from "../services/HaLinkedEntityService.js"
import HaMapUtilities from "../util/HaMapUtilities.js"
import Logger from "../util/Logger.js"
import HaUrlResolveService from '../services/HaUrlResolveService.js';
import TileLayersService from '../services/render/TileLayersRenderService.js';
import EntitiesRenderService from '../services/render/EntitiesRenderService.js';
import InitialViewRenderService from '../services/render/InitialViewRenderService.js';
import { createBaseLayer, MAP_MIN_ZOOM, MAP_MAX_ZOOM } from '../leaflet/BaseLayer.js';
import { ensureMapTilesToken } from '../services/HaMapTilesTokenService.js';
import PluginsRenderService from '../services/render/PluginsRenderService.js';
import GeoJsonRenderService from '../services/render/GeoJsonRenderService.js';
import SpreadMarkersRenderService from '../services/render/SpreadMarkersRenderService.js';

/**
 * One of the buttons the card draws on the map.
 * @typedef {object} MapButton
 * @property {string} label accessible name
 * @property {string} icon icon to show, e.g. "mdi:group"
 * @property {(event: Event) => void} onClick click handler, called with the card as `this`
 * @property {string} [title] tooltip; no title attribute when left out
 * @property {string} [className] CSS class; no class attribute when left out
 * @property {"true"|"false"} [ariaPressed] toggle state; no aria-pressed attribute when left out
 * @property {boolean} [highlighted] draw the icon in the primary colour
 */

export default class MapCard extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
      layout: { type: String }
    };
  }

  setupNeeded = true;
  /** @type {L.Map} */
  map;
  /** @type {ResizeObserver} */
  resizeObserver;
  /** @type {HaHistoryService} */
  historyService;
  /** @type {HaLinkedEntityService} */
  linkedEntityService;
  /** @type {HaDateRangeService} */
  dateRangeManager;
  /** @type {HaUrlResolveService} */
  urlResolver;
  /** @type {string} */
  themeMode;
  /** @type {MapConfig} */
  _config;
  /** @type {TileLayersService} */
  tileLayersService;
  /** @type {EntitiesRenderService} */
  entitiesRenderService;
  /** @type {SpreadMarkersRenderService|undefined} */
  spreadMarkersService;
  /** @type {InitialViewRenderService} */
  initialViewRenderService;
  /** @type {PluginsRenderService} */
  pluginsRenderService;
  /** @type {GeoJsonRenderService} */
  geoJsonRenderService;
  /** @type {{ setDarkMode: (darkMode: boolean) => void, cleanup: () => void, ready: Promise<void> }|undefined} */
  baseLayer;
  /** @type {L.Control.Scale|undefined} */
  scaleControl;
  hasError = false;
  hadError = false;

  setup() {
    Logger.debug("[MapCard] Setting up map card");

    // Clean up existing map instance before reinitializing (e.g. when setConfig triggers a re-setup)
    if (this.map) {
      this._teardown();
    }

    this.themeMode = this._config.themeMode;
    this.map = this._setupMap();
    // redraw the map every time it resizes
    this.resizeObserver = this._setupResizeObserver();

    // Setup core history service
    this.historyService = new HaHistoryService(this.hass);
    // Is history date range enabled?
    if (this._config.historyDateSelection) {
      this.dateRangeManager = new HaDateRangeService(this.hass);
    }
    this.tileLayersService = new TileLayersService({
      map: this.map,
      tileLayersConfig: this._config.tileLayers,
      wmsLayersConfig: this._config.wms,
      urlResolver: this.urlResolver,
      linkedEntityService: this.linkedEntityService,
      dateRangeManager: this.dateRangeManager,
      layerControl: this._config.layerControl,
      vectorLayersConfig: this._config.vectorLayers,
      darkMode: this._isDarkMode(),
      hass: this.hass,
      isRtl: this._isRTL(),
    });
    this.entitiesRenderService = new EntitiesRenderService({
      map: this.map,
      hass: this.hass,
      focusFollowConfig: this._config.focusFollow,
      entityConfigs: this._config.entities,
      linkedEntityService: this.linkedEntityService,
      dateRangeManager: this.dateRangeManager,
      historyService: this.historyService,
      isDarkMode: this._isDarkMode(),
      clusterMarkers: this._config.clusterMarkers,
      focusCenter: {
        entity: this._config.focusEntity,
        x: this._config.x,
        y: this._config.y,
        zoom: this._config.zoom,
        hasExplicitZoom: this._config.hasExplicitZoom,
      },
      geoLocationSources: this._config.geoLocationSources,
      entityDefaults: this._config.entityDefaults,
      entityFilter: this._config.entityFilter,
      conditions: this._config.conditions,
    });
    if (this._config.spreadMarkers) {
      this.spreadMarkersService = new SpreadMarkersRenderService(
        this.map,
        () => this.entitiesRenderService?.entities ?? [],
        () => !this.entitiesRenderService?.clusterMarkers
      );
    }
    this.initialViewRenderService = new InitialViewRenderService(this.map, this._config, this.hass, this.entitiesRenderService);

    this.pluginsRenderService = new PluginsRenderService(this.map, this.hass, this._config.plugins);
    this.geoJsonRenderService = new GeoJsonRenderService(this.map, this.hass, this._config.geojson, this.urlResolver);

    try {
      this.pluginsRenderService.setup();
      this.tileLayersService.setup();
      this._watchLayerButtons();
      this.geoJsonRenderService.setup();
      this.entitiesRenderService.setup();
      this.spreadMarkersService?.setup();
      this.initialViewRenderService.setup();

      this.setupNeeded = false;
      this.hasError = false;
    } catch (e) {
      this.hasError = true;
      this.hadError = true;
      Logger.error(e);
      HaMapUtilities.renderWarningOnMap(this.map, "Error found in first run, check Console");
    }
    Logger.debug("[MapCard] Map card setup complete");
  }

  firstUpdated() {
    if (this.hass && this.isConnected) {
      this.setup();
    }
  };

  render() {
    // Pre-fetch the map_tiles access token as soon as hass arrives so the WS
    // roundtrip overlaps with initial Lit render and ResizeObserver layout.
    if (this.setupNeeded && this.hass && (this._config?.vectorStyle || this._config?.vectorLayers?.length > 0)) {
      ensureMapTilesToken(this.hass);
    }

    // Never build a map on a card that is not in the page. Home Assistant can
    // still call setConfig on a card it has just replaced (a websocket
    // reconnect does this); building then gives a map whose one-shot initial
    // view is skipped, which stays blank if the card is attached again and is
    // otherwise never removed - a window listener keeps it alive.
    // connectedCallback requests an update while a setup is pending, so the
    // build simply happens on attach.
    if (this.setupNeeded && this.hass && this.isConnected && this.shadowRoot?.querySelector('#map')) {
      this.setup();
    }

    if (this.map && !HaMapUtilities.isZooming(this.map)) {
      this._syncMap();
    }

    const isRtl = this._isRTL();

    return html`
            <link rel="stylesheet" href="/static/images/leaflet/leaflet.css">
            <ha-card part="card" header="${this._config.title}">
              <div id="mapContainer" dir="${isRtl ? 'rtl' : 'ltr'}" class="${isRtl ? 'rtl' : ''}" style="${this._getMapContainerStyle()}" @touchstart=${this._stopTouchStart}>
                <div id="map" part="map">
                  ${this._renderMapButtons()}
                </div>
              </div>
            </ha-card>
        `;
  }

  // Bring the live map in line with the current state. render() does this on
  // every update, except while the map is zooming.
  _syncMap() {
    this._syncDarkMode();
    this._syncRtl();
    this._renderServices();
    this._clearErrorBanners();
  }

  _syncDarkMode() {
    const isDark = this._isDarkMode();
    if (isDark !== this._lastDarkMode) {
      this._lastDarkMode = isDark;
      const mapEl = this.shadowRoot?.querySelector('#map');
      if (mapEl?.classList?.toggle) {
        mapEl.classList.toggle('dark', isDark);
        mapEl.classList.toggle('light', !isDark);
      }
      this.baseLayer?.setDarkMode(isDark);
      this.tileLayersService?.setDarkMode?.(isDark);
      this.entitiesRenderService?.setDarkMode?.(isDark);
    }
  }

  _syncRtl() {
    const isRtl = this._isRTL();
    if (isRtl !== Boolean(this._lastRtl)) {
      this._lastRtl = isRtl;
      const mapEl = this.shadowRoot?.querySelector('#map');
      if (mapEl?.classList?.toggle) {
        mapEl.classList.toggle('rtl', isRtl);
      }
      this.map.zoomControl?.setPosition?.(isRtl ? 'topright' : 'topleft');
      this.tileLayersService?.setRtl?.(isRtl);
    }
  }

  _renderServices() {
    this.pluginsRenderService.render(this.hass);
    this.tileLayersService.render();
    this.geoJsonRenderService.render(this.hass);
    this.entitiesRenderService.render(this.hass);
    this.spreadMarkersService?.update();
    this.initialViewRenderService.render(this.hass);
  }

  // Take the error banners off the map once a setup has succeeded after a failed one.
  _clearErrorBanners() {
    if (!this.hasError && this.hadError) {
      HaMapUtilities.removeWarningOnMap(this.map, "Error found, check Console");
      HaMapUtilities.removeWarningOnMap(this.map, "Error found in first run, check Console");
      this.hadError = false;
    }
  }

  /**
   * The buttons stacked under the zoom control, top to bottom. A button's
   * place in this list decides where it sits on the map.
   * @returns {MapButton[]}
   */
  _mapButtons() {
    const buttons = [
      { label: "Reset focus", icon: "mdi:image-filter-center-focus", onClick: this._fitMap },
    ];
    if (this._config.clusterMarkers) {
      buttons.push({ label: "Toggle grouping", icon: "mdi:group", onClick: this._toggleClustering });
    }
    if (this._config.focusHistoryToggle) {
      const includeHistory = this._config.focusFollow.includeHistory;
      const label = includeHistory ? "Focus on entities and history" : "Focus on entities only";
      buttons.push({
        className: "focus-history-toggle",
        label,
        title: label,
        icon: includeHistory ? "mdi:map-marker-path" : "mdi:map-marker-multiple",
        onClick: this._toggleFocusHistory,
      });
    }
    if (this._config.focusFollow && !this._config.focusFollow.isNone) {
      const isFollowPaused = Boolean(this.entitiesRenderService?.isFollowManuallyPaused);
      const label = isFollowPaused ? "Resume auto-fit" : "Pause auto-fit";
      buttons.push({ label, title: label, icon: isFollowPaused ? "mdi:play" : "mdi:pause", onClick: this._toggleFollowPause });
    }
    for (const layerButton of this.tileLayersService?.layerButtons ?? []) {
      buttons.push(this._layerMapButton(layerButton));
    }
    return buttons;
  }

  /**
   * @param {{label: string, icon: string, iconOff: string|null, layer: L.Layer}} layerButton
   * @returns {MapButton} the button that shows or hides that layer
   */
  _layerMapButton(layerButton) {
    const isOn = Boolean(this.map?.hasLayer(layerButton.layer));
    return {
      className: "layer-button",
      label: isOn ? `Hide ${layerButton.label}` : `Show ${layerButton.label}`,
      title: layerButton.label,
      ariaPressed: isOn ? "true" : "false",
      icon: isOn || !layerButton.iconOff ? layerButton.icon : layerButton.iconOff,
      // With an icon per state the icon shows the state; with one icon, colour does.
      highlighted: isOn && !layerButton.iconOff,
      onClick: () => this._toggleLayer(layerButton.layer),
    };
  }

  // Each button's top offset follows from its place in the list.
  _renderMapButtons() {
    const iconColor = this._isMapSurfaceDark() ? "#ffffff" : "#000000";
    const buttonSide = this._buttonSideStyle();
    return this._mapButtons().map((button, index) => {
      const color = button.highlighted ? "var(--primary-color)" : iconColor;
      const style = `color:${color}; position: absolute; top: ${this._buttonTop(index)}px; ${buttonSide} z-index: 1;`;
      return this._renderMapButton(button, style);
    });
  }

  /**
   * A button without a title, class or aria-pressed gets no such attribute at all.
   * @param {MapButton} button
   * @param {string} style colour and position of the button
   * @returns {import("lit").TemplateResult}
   */
  _renderMapButton(button, style) {
    return html`
                  <ha-icon-button
                    part="button"
                    class='${button.className ?? nothing}'
                    label='${button.label}'
                    title='${button.title ?? nothing}'
                    aria-pressed='${button.ariaPressed ?? nothing}'
                    style='${style}'
                    @click=${button.onClick}
                    tabindex="0"
                  >
                    <ha-icon icon="${button.icon}"></ha-icon>
                  </ha-icon-button>
                `;
  }

  // Leaflet shows its zoom control unless map_options.zoomControl turns it off.
  // The card's buttons sit below it, or move up into its place.
  _hasZoomControl() {
    return this._config.mapOptions?.zoomControl ?? true;
  }

  // Top offset of the nth button in the stack under the zoom control (0 = Reset focus).
  _buttonTop(index) {
    return (this._hasZoomControl() ? 75 : 11) + index * 40;
  }

  _buttonSideStyle() {
    return this._isRTL() ? "right: 3px;" : "left: 3px;";
  }

  _fitMap() {
    this.initialViewRenderService?.setup();
  }

  // Switch the fit between entities only and entities plus their history,
  // then re-fit so the change is visible straight away.
  _toggleFocusHistory() {
    const focusFollow = this._config.focusFollow;
    focusFollow.includeHistory = !focusFollow.includeHistory;
    this.requestUpdate();
    this._fitMap();
  }

  _toggleLayer(layer) {
    this.tileLayersService?.toggleLayer(layer);
  }

  // Redraw the layer buttons whenever one of their layers is shown or hidden,
  // from the button or from the layer control, so the highlight stays right.
  _watchLayerButtons() {
    if (!this.tileLayersService?.layerButtons?.length) return;
    this.map.on("layeradd layerremove", (e) => {
      if (this.tileLayersService?.hasLayerButton(e.layer)) {
        this.requestUpdate();
      }
    });
    // Render the buttons immediately when setup() runs from firstUpdated().
    this.requestUpdate();
  }

  _toggleClustering() {
    this.entitiesRenderService?.toggleClustering();
    this.spreadMarkersService?.update();
  }

  _toggleFollowPause() {
    this.entitiesRenderService?.toggleFollowPause();
    this.requestUpdate();
  }

  // Stop touchstart from bubbling out of the map container to HA's
  // swipe-to-change-view gesture recognizer (#212). Leaflet attaches its own
  // touchstart handler on #map (child) and touchmove/touchend on document, so
  // stopping only touchstart on #mapContainer preserves panning and pinch-zoom.
  _stopTouchStart(ev) {
    ev.stopPropagation();
  }

  _setupResizeObserver() {
    if (this.resizeObserver) {
      return this.resizeObserver;
    }

    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === this.map?.getContainer()) {
          this.map?.invalidateSize();
        }
      }
    });

    resizeObserver.observe(this.map.getContainer());
    return resizeObserver;
  }

  /** @returns {L.Map} Leaflet Map */
  _setupMap() {
    // Manages watching external entities.
    this.linkedEntityService = new HaLinkedEntityService(this.hass);
    this.urlResolver = new HaUrlResolveService(this.hass, this.linkedEntityService);

    L.Icon.Default.imagePath = "/static/images/leaflet/images/";

    const mapEl = this.shadowRoot.querySelector('#map');
    // Draw overlays well beyond the view, otherwise they show cut off while zooming out
    const defaultRenderer = this._config.mapOptions?.preferCanvas
      ? L.canvas({ padding: 0.5 })
      : L.svg({ padding: 0.5 });
    const mapOptions = { renderer: defaultRenderer, ...this._config.mapOptions };
    if (this._config.vectorStyle || this._config.vectorLayers?.length > 0) {
      if (mapOptions.minZoom == null) {
        mapOptions.minZoom = MAP_MIN_ZOOM;
      }
      if (mapOptions.maxZoom == null) {
        mapOptions.maxZoom = this._config.effectiveMaxZoom ?? MAP_MAX_ZOOM;
      }
    }
    const isRtl = this._isRTL();
    this._lastRtl = isRtl;
    const map = L.map(mapEl, mapOptions);
    if (isRtl && map.zoomControl?.setPosition) {
      map.zoomControl.setPosition("topright");
    }
    if (isRtl) {
      mapEl.classList.add("rtl");
    }
    // Leaflet's _initLayout() writes inline `style="position: relative;"` when
    // the shadow DOM stylesheet isn't resolved yet, which overrides `#map`'s
    // `position: absolute` and collapses `#map` to 0px inside a min-height container (#268).
    mapEl.style.removeProperty('position');
    // Catch up on updates held back while zooming (see render)
    map.on("zoomend", () => this.requestUpdate());

    // Add dark class if darkmode
    const isDark = this._isDarkMode();
    this._lastDarkMode = isDark;
    mapEl.classList.add(isDark ? 'dark' : 'light');

    const customAttribution =
      this._config.hasExplicitTileLayerAttribution && typeof this._config.tileLayer?.options?.attribution === "string"
        ? this.urlResolver.resolveUrl(this._config.tileLayer.options.attribution)
        : null;

    this.baseLayer = createBaseLayer({
      map,
      vectorStyle: this._config.vectorStyle ?? null,
      mapStyle: this._config.mapStyle ?? null,
      tileLayer: this._config.tileLayer ?? null,
      urlResolver: this.urlResolver,
      hass: this.hass,
      darkMode: isDark,
      customAttribution,
    });
    if (this._config.scaleRuler) {
      this.scaleControl = this._createScaleControl(map);
    }
    return map;
  }

  _createScaleControl(map) {
    const cfg = this._config.scaleRuler;
    const unitLength = this.hass?.config?.unit_system?.length;
    let metric = cfg.metric;
    let imperial = cfg.imperial;
    if (metric === null && imperial === null) {
      if (unitLength === "km") {
        metric = true;
        imperial = false;
      } else if (unitLength === "mi") {
        metric = false;
        imperial = true;
      } else {
        metric = true;
        imperial = true;
      }
    } else {
      metric = metric ?? false;
      imperial = imperial ?? false;
    }
    return L.control.scale({
      metric,
      imperial,
      maxWidth: cfg.maxWidth,
      position: cfg.position,
    }).addTo(map);
  }



  setConfig(config) {
    const previousConfig = this.config;
    const newMapConfig = new MapConfig(config);

    const entitiesOnlyChanged =
      previousConfig &&
      !this.setupNeeded &&
      this.map &&
      this.entitiesRenderService &&
      this._sameConfigExceptEntities(previousConfig, config) &&
      this._sameWildcardEntities(previousConfig.entities ?? [], config.entities ?? []);

    const previousFocusFollow = this._config?.focusFollow;
    this.config = config;
    this._config = newMapConfig;

    if (entitiesOnlyChanged) {
      if (previousFocusFollow) {
        newMapConfig.focusFollow.includeHistory = previousFocusFollow.includeHistory;
      }
      this.entitiesRenderService.focusFollowConfig = newMapConfig.focusFollow;

      const changedEntityIds = this._getChangedEntityIds(
        previousConfig.entities ?? [],
        config.entities ?? []
      );

      this.entitiesRenderService.reconfigure(
        newMapConfig.entities,
        this.hass,
        changedEntityIds
      );
      if (this.initialViewRenderService) {
        this.initialViewRenderService.config = newMapConfig;
      }

      this.setupNeeded = false;
      return;
    }

    this.setupNeeded = true;
  }

  _sameConfigExceptEntities(oldConfig, newConfig) {
    const oldMapConfig = { ...oldConfig };
    const newMapConfig = { ...newConfig };
    delete oldMapConfig.entities;
    delete newMapConfig.entities;

    return this._serializeConfig(oldMapConfig) === this._serializeConfig(newMapConfig);
  }

  _sameWildcardEntities(oldEntities, newEntities) {
    const extractWildcards = (list) => list.filter((ent) => hasWildcard(this._getEntityId(ent)));
    return this._serializeConfig(extractWildcards(oldEntities)) === this._serializeConfig(extractWildcards(newEntities));
  }

  _getChangedEntityIds(oldEntities, newEntities) {
    const onlyLiteral = (list) => list.filter((ent) => !hasWildcard(this._getEntityId(ent)));
    const oldById = new Map(
      MapConfig.firstPerEntity(onlyLiteral(oldEntities)).map((entity) => [this._getEntityId(entity), entity])
    );

    const newById = new Map(
      MapConfig.firstPerEntity(onlyLiteral(newEntities)).map((entity) => [this._getEntityId(entity), entity])
    );

    const allIds = new Set([
      ...oldById.keys(),
      ...newById.keys()
    ]);

    return new Set(
      [...allIds].filter((id) => {
        return this._serializeConfig(oldById.get(id)) !== this._serializeConfig(newById.get(id));
      })
    );
  }

  _serializeConfig(config) {
    // Sort object keys recursively; array order still matters in card configuration.
    return JSON.stringify(config, (key, value) => {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return Object.fromEntries(
          Object.keys(value).sort().map((key) => [key, value[key]])
        );
      }
      return value;
    });
  }

  _getEntityId(entity) {
    return typeof entity === "string" ? entity : entity.entity;
  }

  _getMapContainerStyle() {
    if (this.layout === 'grid' || this.layout === 'panel') {
      return 'height: 100%;';
    }
    if (this._config.aspectRatioCss) {
      return `aspect-ratio: ${this._config.aspectRatioCss};`;
    }
    if (this._config.isAutoSize) {
      return 'aspect-ratio: 1 / 1;';
    }
    return `min-height: ${this._config.mapHeight}px`;
  }

  // The height of your card. Home Assistant uses this to automatically
  // distribute all cards over the available columns.
  getCardSize() {
    if (this._config.aspectRatio && !this._config.hasExplicitCardSize) {
      const { w, h } = this._config.aspectRatio;
      return 1 + Math.floor((100 * h / w) / 25) || 3;
    }
    return this._config.isAutoSize ? 5 : this._config.cardSize;
  }

  // Grid sizing defaults for Home Assistant's Sections view layout.
  getGridOptions() {
    const rows = this._config?.hasExplicitCardSize && typeof this._config.cardSize === 'number'
      ? Math.max(2, this._config.cardSize)
      : 4;
    return {
      columns: 'full',
      rows,
      min_columns: 6,
      min_rows: 2,
    };
  }

  connectedCallback() {
    super.connectedCallback();
    Logger.debug("[MapCard.connectedCallback] called");
    if (this.setupNeeded) {
      this.requestUpdate();
    }
  }

  _teardown() {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.historyService?.unsubscribe();
    this.dateRangeManager?.disconnect();
    this.dateRangeManager = undefined;
    this.linkedEntityService?.disconnect();
    this.urlResolver?.disconnect?.();
    this.pluginsRenderService?.cleanup();
    this.tileLayersService?.cleanup?.();
    this.geoJsonRenderService?.cleanup();
    this.spreadMarkersService?.cleanup();
    this.spreadMarkersService = undefined;
    this.entitiesRenderService?.cleanup();
    this.initialViewRenderService?.cleanup?.();
    this.baseLayer?.cleanup();
    this.baseLayer = undefined;
    this.scaleControl?.remove?.();
    this.scaleControl = undefined;
    this._lastDarkMode = undefined;
    this._lastRtl = undefined;
    this.map.remove();
    this.map = undefined;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    Logger.debug("[MapCard.disconnectedCallback] called");
    if (this.map) {
      this._teardown();
      this.setupNeeded = true;
    }
  }

  _isDarkMode() {
    const mode = this.themeMode ?? this._config?.themeMode;
    return (
      mode === "dark" ||
      (mode === "auto" && Boolean(this.hass?.themes?.darkMode))
    );
  }

  _isMapSurfaceDark() {
    const dark = this._isDarkMode();
    if (this._config?.vectorStyle && this._config?.mapStyle) {
      return this._config.mapStyle.isDarkStyle(dark);
    }
    return dark;
  }

  _isRTL() {
    const lang = this.hass?.language;
    const translations = this.hass?.translationMetadata?.translations;
    if (lang && translations?.[lang]?.isRTL !== undefined) {
      return Boolean(translations[lang].isRTL);
    }
    if (this.dir) {
      return this.dir.toLowerCase() === "rtl";
    }
    return typeof document !== "undefined" && document.dir?.toLowerCase() === "rtl";
  }

  static getStubConfig(hass) {
    // Keep the card picker preview lightweight (#249): avoid history_start
    // subscriptions and cap to at most 2 entities (preferring zone.home).
    const hasCoords = (entityId) => {
      const entity = hass?.states?.[entityId];
      return Boolean(
        entity?.state &&
        entity?.attributes?.latitude != null &&
        entity?.attributes?.longitude != null
      );
    };

    const allWithCoords = Object.keys(hass?.states ?? {}).filter(hasCoords);
    const sampleEntities = [];
    if (allWithCoords.includes('zone.home')) {
      sampleEntities.push('zone.home');
    }
    for (const entityId of allWithCoords) {
      if (sampleEntities.length >= 2) break;
      if (!sampleEntities.includes(entityId)) {
        sampleEntities.push(entityId);
      }
    }

    return {
      type: 'custom:map-card',
      entities: sampleEntities
    };
  }

  static get styles() {
    return css`
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        height: 100%;
        display: flex;
        width: 100%;
        flex-direction: column;
        overflow: hidden;
      }
      #mapContainer {
        position: relative;
        flex: 1 1 auto;
        border-radius: var(--ha-card-border-radius, 12px);
        overflow: hidden;
        z-index: 0;
        width: 100%;
      }
      /* Absolute positioning decouples Leaflet's container from flex sizing,
         preventing a WebKit/Safari layout feedback loop that grows #map to
         millions of pixels and triggers a tile-request storm (#218).
         !important ensures Leaflet's inline position: relative cannot
         override it and collapse #map to 0px (#268). */
      #map {
        position: absolute !important;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .leaflet-pane {
        z-index: 0 !important;
      }
      .leaflet-edit-resize {
        border-radius: 50%;
        cursor: nesw-resize !important;
      }
      .leaflet-control,
      .leaflet-top,
      .leaflet-bottom {
        z-index: 1 !important;
      }
      #map.rtl .leaflet-control-attribution,
      #map.rtl .maplibregl-ctrl-bottom-left {
        direction: ltr;
      }
      .leaflet-tooltip {
        padding: 8px;
        font-size: 90%;
        background: rgba(80, 80, 80, 0.9) !important;
        color: white !important;
        border-radius: 4px;
        box-shadow: none !important;
      }
      .distance-tooltip {
        padding: 4px 8px;
        font-size: 12px;
        font-weight: bold;
        background: rgba(0, 0, 0, 0.8) !important;
        color: white !important;
        border-radius: 12px;
        border: none !important;
        white-space: nowrap;
      }
      .distance-tooltip::before {
        display: none;
      }
      #map.dark {
         background: #090909;
        color: #ffffff;
        --map-filter: invert(0.9) hue-rotate(170deg) brightness(1.5)
          contrast(1.2) saturate(0.3);
      }
      #map.dark .leaflet-control-attribution {
        background: #000000cc;
        color: #ffffff;
      }
      #map.dark .leaflet-control-attribution a {
        color: #ffffff;
      }
      #map.light {
        background: #ffffff;
        color: #000000;
        --map-filter: invert(0);
      }
      .dark .leaflet-bar a {
        background-color: #1c1c1c;
        color: #ffffff;
      }
      .dark .leaflet-bar a:hover {
        background-color: #313131;
      }
      .dark .leaflet-control-layers {
        background-color: #1c1c1c;
        color: #ffffff;
      }
      .leaflet-control-scale {
        cursor: unset !important;
      }
      .leaflet-control-scale-line {
        font-size: 12px;
        color: var(--primary-text-color, #212121);
        background: rgba(255, 255, 255, 0.8);
        border-color: var(--primary-text-color, #212121);
        text-shadow: none;
        direction: ltr;
      }
      #map.dark .leaflet-control-scale-line {
        color: #ffffff;
        background: rgba(28, 28, 28, 0.8);
        border-color: #ffffff;
      }
      #map.light .leaflet-control-scale-line {
        color: #212121;
        background: rgba(255, 255, 255, 0.8);
        border-color: #212121;
      }
      /* Only raster tiles are inverted for dark mode; vector styles ship their
         own dark cartography. */
      .leaflet-tile-pane .leaflet-tile {
        filter: var(--map-filter);
      }
      /* Layers with dark_mode_filter: false (e.g. satellite imagery) keep
         their own colours. */
      .leaflet-tile-pane .map-card-no-dark-filter .leaflet-tile {
        filter: none;
      }
      /* The only rules the MapLibre canvas needs from its stylesheet; the
         rest styles controls and popups we do not render. Absolute positioning
         on .leaflet-gl-layer ensures multiple GL layers stack at (0, 0) instead
         of flowing vertically below each other inside tilePane. */
      .maplibregl-map {
        position: relative;
        overflow: hidden;
      }
      .leaflet-gl-layer {
        position: absolute;
        top: 0;
        left: 0;
        z-index: 0;
      }
      .maplibregl-canvas {
        position: absolute;
        top: 0;
        left: 0;
      }
      /* Bundled Leaflet.markercluster styles (avoids external unpkg.com requests) */
      .leaflet-cluster-anim .leaflet-marker-icon,
      .leaflet-cluster-anim .leaflet-marker-shadow {
        transition: transform 0.3s ease-out, opacity 0.3s ease-in;
      }
      .leaflet-cluster-spider-leg {
        transition: stroke-dashoffset 0.3s ease-out, stroke-opacity 0.3s ease-in;
      }
      .marker-cluster-small {
        background-color: rgba(181, 226, 140, 0.6);
      }
      .marker-cluster-small div {
        background-color: rgba(110, 204, 57, 0.6);
      }
      .marker-cluster-medium {
        background-color: rgba(241, 211, 87, 0.6);
      }
      .marker-cluster-medium div {
        background-color: rgba(240, 194, 12, 0.6);
      }
      .marker-cluster-large {
        background-color: rgba(253, 156, 115, 0.6);
      }
      .marker-cluster-large div {
        background-color: rgba(241, 128, 23, 0.6);
      }
      .marker-cluster {
        background-clip: padding-box;
        border-radius: 20px;
      }
      .marker-cluster div {
        width: 30px;
        height: 30px;
        margin-left: 5px;
        margin-top: 5px;
        text-align: center;
        border-radius: 15px;
        font: 12px "Helvetica Neue", Arial, Helvetica, sans-serif;
      }
      .marker-cluster span {
        line-height: 30px;
      }
    `;
  }
}
