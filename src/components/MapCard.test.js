import { jest, describe, beforeEach, afterEach, it, expect } from '@jest/globals';
import L from 'leaflet';
import MapCard from './MapCard.js';

jest.mock('leaflet');
jest.mock('lit', () => ({
  LitElement: class LitElement {
    static get properties() { return {}; }
    static get styles() { return ''; }
    requestUpdate() {}
    connectedCallback() {}
  },
  // The static template text, plus nested lists of templates (the map buttons).
  html: (strings, ...values) => strings.reduce(
    (markup, text, i) => markup + (Array.isArray(values[i - 1]) ? values[i - 1].join('') : '') + text
  ),
  css: (strings) => strings.join('')
}));
jest.mock('../util/Logger.js');

describe('MapCard', () => {
  let card;

  beforeEach(() => {
    card = new MapCard();
    // The mocked LitElement is not a DOM node; these cases are an attached card.
    card.isConnected = true;
    card.setup = jest.fn();
    card.requestUpdate = jest.fn();
    card.shadowRoot = {
      querySelector: jest.fn()
    };
  });

  describe('firstUpdated', () => {
    it('should call setup() when hass is available', () => {
      card.hass = { states: {}, themes: {} };

      card.firstUpdated();

      expect(card.setup).toHaveBeenCalled();
    });

    it('should not call setup() when hass is unavailable', () => {
      card.hass = undefined;

      card.firstUpdated();

      expect(card.setup).not.toHaveBeenCalled();
    });
  });

  describe('render', () => {
    beforeEach(() => {
      card._config = {
        title: 'Test',
        mapHeight: 300
      };
      card.hass = { states: {}, themes: { darkMode: false } };
      card.themeMode = 'light';
    });

    it('should call setup() when setupNeeded, hass is available, and #map exists', () => {
      card.setupNeeded = true;
      card.shadowRoot.querySelector.mockReturnValue(document.createElement('div'));

      card.render();

      expect(card.setup).toHaveBeenCalled();
      expect(card.shadowRoot.querySelector).toHaveBeenCalledWith('#map');
    });

    it('should not call setup() when setupNeeded is false', () => {
      card.setupNeeded = false;
      card.shadowRoot.querySelector.mockReturnValue(document.createElement('div'));

      card.render();

      expect(card.setup).not.toHaveBeenCalled();
    });

    it('should not call setup() when hass is unavailable', () => {
      card.setupNeeded = true;
      card.hass = undefined;
      card.shadowRoot.querySelector.mockReturnValue(document.createElement('div'));

      card.render();

      expect(card.setup).not.toHaveBeenCalled();
    });

    it('should not call setup() when #map element is missing', () => {
      card.setupNeeded = true;
      card.shadowRoot.querySelector.mockReturnValue(null);

      card.render();

      expect(card.setup).not.toHaveBeenCalled();
    });
  });

  describe('connectedCallback', () => {
    it('should request an update when setupNeeded is true', () => {
      card.setupNeeded = true;

      card.connectedCallback();

      expect(card.requestUpdate).toHaveBeenCalled();
    });

    it('should not request an update when setupNeeded is false', () => {
      card.setupNeeded = false;

      card.connectedCallback();

      expect(card.requestUpdate).not.toHaveBeenCalled();
    });
  });

  describe('_sameConfigExceptEntities', () => {
    it('ignores added, removed, and restyled entities without mutating either config', () => {
      const oldConfig = Object.freeze({
        zoom: 12,
        entities: ['geo_location.removed', { entity: 'geo_location.kept', color: 'red' }],
      });
      const newConfig = Object.freeze({
        zoom: 12,
        entities: [{ entity: 'geo_location.kept', color: 'yellow' }, 'geo_location.added'],
      });

      expect(card._sameConfigExceptEntities(oldConfig, newConfig)).toBe(true);
      expect(oldConfig.entities).toHaveLength(2);
      expect(newConfig.entities).toHaveLength(2);
    });

    it('treats missing and empty entity lists alike', () => {
      expect(card._sameConfigExceptEntities({ zoom: 12 }, { zoom: 12, entities: [] })).toBe(true);
    });

    it('ignores object key order at every depth, including inside arrays', () => {
      const oldConfig = {
        zoom: 12,
        map_options: { zoomControl: true, center: [1, 2] },
        tile_layers: [{ url: '/tiles', options: { opacity: 0.5, attribution: 'Tiles' } }],
      };
      const newConfig = {
        tile_layers: [{ options: { attribution: 'Tiles', opacity: 0.5 }, url: '/tiles' }],
        map_options: { center: [1, 2], zoomControl: true },
        zoom: 12,
      };

      expect(card._sameConfigExceptEntities(oldConfig, newConfig)).toBe(true);
    });

    it.each([
      [{ zoom: 12 }, { zoom: 13 }],
      [{ tile_layer_url: '/old' }, { tile_layer_url: '/new' }],
      [{ vector_style: 'ha' }, { vector_style: 'https://styles.example.com/light.json' }],
      [{ map_options: { zoomControl: true } }, { map_options: { zoomControl: false } }],
      [{ zoom: 12 }, { zoom: 12, title: 'New title' }],
      [{ zoom: 12, title: 'Old title' }, { zoom: 12 }],
      [{ map_options: { center: [1, 2] } }, { map_options: { center: [2, 1] } }],
      [{ tile_layers: [{ url: '/a' }, { url: '/b' }] }, { tile_layers: [{ url: '/b' }, { url: '/a' }] }],
    ])('detects changes to non-entity configuration: %j -> %j', (oldConfig, newConfig) => {
      expect(card._sameConfigExceptEntities(oldConfig, newConfig)).toBe(false);
    });
  });

  describe('_getChangedEntityIds', () => {
    it('reports added, removed, and restyled IDs while excluding unchanged entities', () => {
      const oldEntities = [
        'geo_location.kept',
        'geo_location.removed',
        { entity: 'geo_location.restyled', color: 'red', size: 20 },
      ];
      const newEntities = [
        { entity: 'geo_location.restyled', color: 'yellow', size: 15 },
        'geo_location.added',
        'geo_location.kept',
      ];

      expect(card._getChangedEntityIds(oldEntities, newEntities)).toEqual(new Set([
        'geo_location.removed', 'geo_location.restyled', 'geo_location.added',
      ]));
    });

    it('ignores entity list order and nested object key order', () => {
      const oldEntities = [
        'geo_location.other',
        { entity: 'geo_location.kept', tap_action: { action: 'call-service', data: { a: 1, b: 2 } } },
      ];
      const newEntities = [
        { tap_action: { data: { b: 2, a: 1 }, action: 'call-service' }, entity: 'geo_location.kept' },
        'geo_location.other',
      ];

      expect(card._getChangedEntityIds(oldEntities, newEntities)).toEqual(new Set());
    });

    it('detects a change from a string ID to a styled entity config', () => {
      expect(card._getChangedEntityIds(
        ['geo_location.strike'],
        [{ entity: 'geo_location.strike', color: 'red' }]
      )).toEqual(new Set(['geo_location.strike']));
    });

    it('handles empty lists', () => {
      expect(card._getChangedEntityIds([], [])).toEqual(new Set());
      expect(card._getChangedEntityIds([], ['geo_location.added'])).toEqual(new Set(['geo_location.added']));
      expect(card._getChangedEntityIds(['geo_location.removed'], [])).toEqual(new Set(['geo_location.removed']));
    });
  });

  describe('setConfig', () => {
    it('reconciles entity-only updates while preserving the map and its current view', () => {
      card.setConfig({ zoom: 12, entities: ['geo_location.old'] });
      const map = { remove: jest.fn(), setView: jest.fn() };
      card.map = map;
      card.hass = { states: {} };
      card.entitiesRenderService = { reconfigure: jest.fn() };
      card.setupNeeded = false;
      const newConfig = { entities: [{ entity: 'geo_location.new', color: 'red' }], zoom: 12 };

      card.setConfig(newConfig);

      expect(card.entitiesRenderService.reconfigure).toHaveBeenCalledWith(
        card._config.entities, card.hass, new Set(['geo_location.old', 'geo_location.new'])
      );
      expect(card._config.entities[0].id).toBe('geo_location.new');
      expect(card.config).toBe(newConfig);
      expect(card.map).toBe(map);
      expect(card.setupNeeded).toBe(false);
      expect(map.remove).not.toHaveBeenCalled();
      expect(map.setView).not.toHaveBeenCalled();
    });

    it('requests setup for the initial configuration', () => {
      card.setConfig({ entities: ['geo_location.strike'] });

      expect(card.setupNeeded).toBe(true);
    });

    it('requests a rebuild when map configuration changes', () => {
      card.setConfig({ zoom: 12, entities: ['geo_location.strike'] });
      card.map = {};
      card.entitiesRenderService = { reconfigure: jest.fn() };
      card.setupNeeded = false;

      card.setConfig({ zoom: 13, entities: ['geo_location.strike'] });

      expect(card.setupNeeded).toBe(true);
      expect(card.entitiesRenderService.reconfigure).not.toHaveBeenCalled();
    });

    it('keeps a pending map rebuild when another entity update arrives before rendering', () => {
      card.setConfig({ zoom: 12, entities: ['geo_location.strike'] });
      card.map = {};
      card.entitiesRenderService = { reconfigure: jest.fn() };
      card.setupNeeded = false;
      card.setConfig({ zoom: 13, entities: ['geo_location.strike'] });

      card.setConfig({ zoom: 13, entities: ['geo_location.strike', 'geo_location.added'] });

      expect(card.setupNeeded).toBe(true);
      expect(card.entitiesRenderService.reconfigure).not.toHaveBeenCalled();
    });
  });

  it('passes the latest hass snapshot into the normal entity render path', () => {
    card.setConfig({ entities: ['geo_location.strike'] });
    card.map = {};
    card.setupNeeded = false;
    card.hass = { states: {} };
    card.pluginsRenderService = { render: jest.fn() };
    card.tileLayersService = { render: jest.fn() };
    card.geoJsonRenderService = { render: jest.fn() };
    card.entitiesRenderService = { render: jest.fn() };
    card.initialViewRenderService = { render: jest.fn() };

    card.render();
    expect(card.entitiesRenderService.render).toHaveBeenLastCalledWith(card.hass);

    card.hass = { states: { 'geo_location.strike': { state: 'updated' } } };
    card.render();
    expect(card.entitiesRenderService.render).toHaveBeenLastCalledWith(card.hass);
  });

  describe('layer buttons', () => {
    it('_toggleLayer hands the layer to the tile layers service', () => {
      const layer = {};
      card.tileLayersService = { toggleLayer: jest.fn() };

      card._toggleLayer(layer);

      expect(card.tileLayersService.toggleLayer).toHaveBeenCalledWith(layer);
    });

    it('_watchLayerButtons redraws only when a button layer is added or removed', () => {
      const buttonLayer = {};
      let handler;
      card.map = { on: jest.fn((events, fn) => { handler = fn; }) };
      card.tileLayersService = {
        layerButtons: [{ layer: buttonLayer }],
        hasLayerButton: (l) => l === buttonLayer,
      };

      card._watchLayerButtons();

      expect(card.map.on).toHaveBeenCalledWith('layeradd layerremove', expect.any(Function));
      expect(card.requestUpdate).toHaveBeenCalledTimes(1);
      handler({ layer: {} });
      expect(card.requestUpdate).toHaveBeenCalledTimes(1);
      handler({ layer: buttonLayer });
      expect(card.requestUpdate).toHaveBeenCalledTimes(2);
    });

    it('_watchLayerButtons does nothing when no layer has a button', () => {
      card.map = { on: jest.fn() };
      card.tileLayersService = { layerButtons: [] };

      card._watchLayerButtons();

      expect(card.map.on).not.toHaveBeenCalled();
    });
  });

  describe('dark mode filter opt-out', () => {
    it('styles drop the filter for tiles in a layer with the opt-out class', () => {
      const cssText = String(MapCard.styles);
      expect(cssText).toContain('.leaflet-tile-pane .map-card-no-dark-filter .leaflet-tile');
    });
  });

  describe('_hasZoomControl', () => {
    it('is on by default', () => {
      card._config = { mapOptions: {} };

      expect(card._hasZoomControl()).toBe(true);
    });

    it('is off when map_options turns it off', () => {
      card._config = { mapOptions: { zoomControl: false } };

      expect(card._hasZoomControl()).toBe(false);
    });
  });

  describe('_buttonTop', () => {
    it('stacks buttons 40px apart below the zoom control', () => {
      card._config = { mapOptions: {} };

      expect([0, 1, 2].map((i) => card._buttonTop(i))).toEqual([75, 115, 155]);
    });

    it('moves the stack up when the zoom control is off', () => {
      card._config = { mapOptions: { zoomControl: false } };

      expect([0, 1, 2].map((i) => card._buttonTop(i))).toEqual([11, 51, 91]);
    });
  });

  describe('_toggleFocusHistory', () => {
    it('flips history in the fit, redraws the button and re-fits the map', () => {
      card._config = { focusFollow: { includeHistory: false } };
      card.initialViewRenderService = { setup: jest.fn() };

      card._toggleFocusHistory();

      expect(card._config.focusFollow.includeHistory).toBe(true);
      expect(card.requestUpdate).toHaveBeenCalled();
      expect(card.initialViewRenderService.setup).toHaveBeenCalledTimes(1);

      card._toggleFocusHistory();

      expect(card._config.focusFollow.includeHistory).toBe(false);
      expect(card.initialViewRenderService.setup).toHaveBeenCalledTimes(2);
    });
  });

  describe('getStubConfig', () => {
    it('omits history_start and caps entities to at most 2, preferring zone.home (#249)', () => {
      const hass = {
        states: {
          'device_tracker.a': { state: 'home', attributes: { latitude: 1, longitude: 2 } },
          'device_tracker.b': { state: 'not_home', attributes: { latitude: 3, longitude: 4 } },
          'zone.home': { state: 'zoning', attributes: { latitude: 5, longitude: 6 } },
          'person.c': { state: 'home', attributes: { latitude: 7, longitude: 8 } },
          'sensor.no_coords': { state: '10', attributes: {} },
        },
      };

      const stub = MapCard.getStubConfig(hass);

      expect(stub).toEqual({
        type: 'custom:map-card',
        entities: ['zone.home', 'device_tracker.a'],
      });
      expect(stub.history_start).toBeUndefined();
    });

    it('handles empty or zero-coordinate entities safely', () => {
      expect(MapCard.getStubConfig({ states: {} })).toEqual({
        type: 'custom:map-card',
        entities: [],
      });
      expect(MapCard.getStubConfig({
        states: { 'device_tracker.equator': { state: 'home', attributes: { latitude: 0, longitude: 0 } } },
      })).toEqual({
        type: 'custom:map-card',
        entities: ['device_tracker.equator'],
      });
    });
  });

  describe('styles', () => {
    it('sets :host to display: block and height: 100% for panel/grid views (#182)', () => {
      const styles = String(MapCard.styles);
      expect(styles).toMatch(/:host\s*\{[^}]*display:\s*block;[^}]*height:\s*100%;/);
    });

    it('positions #map absolutely (!important) inside a relatively positioned #mapContainer (#218, #268)', () => {
      const styles = String(MapCard.styles);
      expect(styles).toMatch(/#mapContainer\s*\{[^}]*position:\s*relative;/);
      expect(styles).toMatch(/#map\s*\{[^}]*position:\s*absolute\s*!important;[^}]*inset:\s*0;/);
    });

    it('scopes dark mode filter to raster .leaflet-tile elements and includes MapLibre canvas styles (#203)', () => {
      const styles = String(MapCard.styles);
      expect(styles).toMatch(/\.leaflet-tile-pane\s+\.leaflet-tile\s*\{[^}]*filter:\s*var\(--map-filter\);/);
      expect(styles).not.toMatch(/\.leaflet-tile-pane\s*\{/);
      expect(styles).toMatch(/\.leaflet-gl-layer\s*\{[^}]*position:\s*absolute;[^}]*top:\s*0;[^}]*left:\s*0;[^}]*z-index:\s*0;/);
      expect(styles).toMatch(/\.maplibregl-map\s*\{[^}]*position:\s*relative;/);
      expect(styles).toMatch(/\.maplibregl-canvas\s*\{[^}]*position:\s*absolute;/);
    });
  });

  describe('_stopTouchStart', () => {
    it('stops touchstart propagation so mobile map pans do not switch dashboard tabs (#212)', () => {
      const ev = { stopPropagation: jest.fn() };
      card._stopTouchStart(ev);
      expect(ev.stopPropagation).toHaveBeenCalledTimes(1);
    });
  });

  describe('_setupMap', () => {
    let mapEl, mockMap;

    beforeEach(() => {
      jest.clearAllMocks();
      jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
      mapEl = {
        style: { position: '', removeProperty: jest.fn(function (prop) { if (prop === 'position') this.position = ''; }) },
        classList: { add: jest.fn() },
      };
      mockMap = { on: jest.fn(), addLayer: jest.fn() };
      L.Icon = { Default: {} };
      L.svg = jest.fn(() => ({ type: 'svg' }));
      L.canvas = jest.fn(() => ({ type: 'canvas' }));
      L.map = jest.fn((el) => {
        // Simulate Leaflet _initLayout() setting inline position: relative
        el.style.position = 'relative';
        return mockMap;
      });
      card.shadowRoot = { querySelector: jest.fn(() => mapEl) };
      card.hass = { states: {}, themes: { darkMode: false } };
      card.themeMode = 'light';
      card._config = { mapOptions: {}, tileLayer: null };
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('clears Leaflet inline position: relative from #map after L.map() (#268)', () => {
      card._setupMap();

      expect(mapEl.style.removeProperty).toHaveBeenCalledWith('position');
      expect(mapEl.style.position).toBe('');
    });

    it('uses L.svg({ padding: 0.5 }) by default, L.canvas when preferCanvas is true, and respects custom renderer (#267)', () => {
      card._setupMap();
      expect(L.svg).toHaveBeenCalledWith({ padding: 0.5 });
      expect(L.map).toHaveBeenLastCalledWith(mapEl, expect.objectContaining({ renderer: { type: 'svg' } }));

      card._config = { mapOptions: { preferCanvas: true }, tileLayer: null };
      card._setupMap();
      expect(L.canvas).toHaveBeenCalledWith({ padding: 0.5 });
      expect(L.map).toHaveBeenLastCalledWith(mapEl, expect.objectContaining({ renderer: { type: 'canvas' } }));

      const customRenderer = { type: 'custom' };
      card._config = { mapOptions: { renderer: customRenderer }, tileLayer: null };
      card._setupMap();
      expect(L.map).toHaveBeenLastCalledWith(mapEl, expect.objectContaining({ renderer: customRenderer }));
    });

    it('sets minZoom 1 and maxZoom on L.map when vectorStyle is configured, respecting explicit map_options (#203)', () => {
      card._config = {
        mapOptions: {},
        vectorStyle: { light: '/static/map/light.json', dark: '/static/map/dark.json', getStyle: () => '/static/map/light.json' },
        effectiveMaxZoom: 20,
        tileLayer: null,
      };
      card._setupMap();
      expect(L.map).toHaveBeenLastCalledWith(mapEl, expect.objectContaining({ minZoom: 1, maxZoom: 20 }));

      card._config = {
        mapOptions: { minZoom: 3, maxZoom: 18 },
        vectorStyle: { light: '/static/map/light.json', dark: '/static/map/dark.json', getStyle: () => '/static/map/light.json' },
        effectiveMaxZoom: 20,
        tileLayer: null,
      };
      card._setupMap();
      expect(L.map).toHaveBeenLastCalledWith(mapEl, expect.objectContaining({ minZoom: 3, maxZoom: 18 }));

      card._config = {
        mapOptions: {},
        vectorStyle: null,
        vectorLayers: [{ style: { light: '/static/map/light.json' } }],
        effectiveMaxZoom: 21,
        tileLayer: null,
      };
      card._setupMap();
      expect(L.map).toHaveBeenLastCalledWith(mapEl, expect.objectContaining({ minZoom: 1, maxZoom: 21 }));
    });
  });

  describe('dark mode and baseLayer lifecycle (#203)', () => {
    it('syncs dark mode class and notifies baseLayer and tileLayersService on render', () => {
      const toggle = jest.fn();
      card.setConfig({ entities: ['geo_location.strike'] });
      card.map = {};
      card.setupNeeded = false;
      card.themeMode = 'auto';
      card.hass = { states: {}, themes: { darkMode: true } };
      card.shadowRoot.querySelector.mockReturnValue({ classList: { toggle } });
      card.baseLayer = { setDarkMode: jest.fn(), cleanup: jest.fn() };
      card.pluginsRenderService = { render: jest.fn() };
      card.tileLayersService = { render: jest.fn(), setDarkMode: jest.fn() };
      card.geoJsonRenderService = { render: jest.fn() };
      card.entitiesRenderService = { render: jest.fn() };
      card.initialViewRenderService = { render: jest.fn() };

      card.render();

      expect(toggle).toHaveBeenCalledWith('dark', true);
      expect(toggle).toHaveBeenCalledWith('light', false);
      expect(card.baseLayer.setDarkMode).toHaveBeenCalledWith(true);
      expect(card.tileLayersService.setDarkMode).toHaveBeenCalledWith(true);
    });

    it('cleans up baseLayer, tileLayersService, initialViewRenderService, and dateRangeManager on teardown', () => {
      const cleanup = jest.fn();
      const tileCleanup = jest.fn();
      const initialViewCleanup = jest.fn();
      const dateRangeDisconnect = jest.fn();
      card.baseLayer = { cleanup };
      card.tileLayersService = { cleanup: tileCleanup };
      card.initialViewRenderService = { cleanup: initialViewCleanup };
      card.dateRangeManager = { disconnect: dateRangeDisconnect };
      card.map = { remove: jest.fn() };

      card._teardown();

      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(tileCleanup).toHaveBeenCalledTimes(1);
      expect(initialViewCleanup).toHaveBeenCalledTimes(1);
      expect(dateRangeDisconnect).toHaveBeenCalledTimes(1);
      expect(card.dateRangeManager).toBeUndefined();
      expect(card.baseLayer).toBeUndefined();
      expect(card.map).toBeUndefined();
    });

    it('handles _fitMap, _toggleClustering, and getCardSize safely', () => {
      expect(() => card._fitMap()).not.toThrow();
      expect(() => card._toggleClustering()).not.toThrow();

      card.initialViewRenderService = { setup: jest.fn() };
      card.entitiesRenderService = { toggleClustering: jest.fn() };
      card._fitMap();
      card._toggleClustering();
      expect(card.initialViewRenderService.setup).toHaveBeenCalledTimes(1);
      expect(card.entitiesRenderService.toggleClustering).toHaveBeenCalledTimes(1);

      card.setConfig({ entities: ['geo_location.strike'], card_size: 'auto' });
      expect(card.getCardSize()).toBe(5);
      card.setConfig({ entities: ['geo_location.strike'], card_size: 8 });
      expect(card.getCardSize()).toBe(8);
    });

    it('detects changes on the first (active) duplicate entity entry in _getChangedEntityIds', () => {
      const oldEntities = [
        { entity: 'person.a', color: 'red' },
        { entity: 'person.a', color: 'blue' },
      ];
      const newEntities = [
        { entity: 'person.a', color: 'green' },
        { entity: 'person.a', color: 'blue' },
      ];
      expect(card._getChangedEntityIds(oldEntities, newEntities)).toEqual(new Set(['person.a']));

      const ignoredDupChange = [
        { entity: 'person.a', color: 'red' },
        { entity: 'person.a', color: 'yellow' },
      ];
      expect(card._getChangedEntityIds(oldEntities, ignoredDupChange)).toEqual(new Set());
    });

    it('resolves _isDarkMode from _config.themeMode before setup() runs', () => {
      card.themeMode = undefined;
      card.setConfig({ entities: ['geo_location.strike'], theme_mode: 'dark' });
      expect(card._isDarkMode()).toBe(true);

      card.setConfig({ entities: ['geo_location.strike'], theme_mode: 'auto' });
      card.hass = { themes: { darkMode: true } };
      expect(card._isDarkMode()).toBe(true);
    });

    it('skips redundant dark-mode DOM toggles on repeated renders and bundles markercluster CSS without unpkg', () => {
      const toggle = jest.fn();
      card.setConfig({ entities: ['geo_location.strike'] });
      card.map = {};
      card.setupNeeded = false;
      card.themeMode = 'auto';
      card.hass = { states: {}, themes: { darkMode: true } };
      card.shadowRoot.querySelector.mockReturnValue({ classList: { toggle } });
      card.baseLayer = { setDarkMode: jest.fn(), cleanup: jest.fn() };
      card.pluginsRenderService = { render: jest.fn() };
      card.tileLayersService = { render: jest.fn(), setDarkMode: jest.fn() };
      card.geoJsonRenderService = { render: jest.fn() };
      card.entitiesRenderService = { render: jest.fn() };
      card.initialViewRenderService = { render: jest.fn() };

      card.render();
      card.render();
      expect(card.baseLayer.setDarkMode).toHaveBeenCalledTimes(1);
      expect(card.tileLayersService.setDarkMode).toHaveBeenCalledTimes(1);
      expect(toggle).toHaveBeenCalledTimes(2);

      // Flipping dark mode triggers update again
      card.hass = { states: {}, themes: { darkMode: false } };
      card.render();
      expect(card.baseLayer.setDarkMode).toHaveBeenCalledTimes(2);
      expect(card.baseLayer.setDarkMode).toHaveBeenLastCalledWith(false);

      const styles = MapCard.styles.toString();
      expect(styles).toContain('.marker-cluster-small');
      expect(styles).toContain('.leaflet-cluster-anim');
    });

    it('stacks left-hand buttons with _buttonTop and toggles follow pause safely (#273)', () => {
      card.setConfig({ entities: ['geo_location.strike'] });
      expect(card._buttonTop(0)).toBe(75);
      expect(card._buttonTop(1)).toBe(115);
      expect(card._buttonTop(2)).toBe(155);

      card.setConfig({ entities: ['geo_location.strike'], map_options: { zoomControl: false } });
      expect(card._buttonTop(0)).toBe(11);
      expect(card._buttonTop(1)).toBe(51);
      expect(card._buttonTop(2)).toBe(91);

      expect(() => card._toggleFollowPause()).not.toThrow();
      expect(card.requestUpdate).toHaveBeenCalledTimes(1);

      card.entitiesRenderService = { toggleFollowPause: jest.fn() };
      card._toggleFollowPause();
      expect(card.entitiesRenderService.toggleFollowPause).toHaveBeenCalledTimes(1);
      expect(card.requestUpdate).toHaveBeenCalledTimes(2);
    });

    it('creates scale_ruler respecting HA unit_system and cleans it up on _teardown', () => {
      const mockScaleControl = { addTo: jest.fn(), remove: jest.fn() };
      mockScaleControl.addTo.mockReturnValue(mockScaleControl);
      const scaleSpy = jest.spyOn(L.control, 'scale').mockReturnValue(mockScaleControl);
      const fakeMap = { remove: jest.fn() };

      try {
        // Metric HA instance
        card.setConfig({ x: 51.2, y: 3.6, scale_ruler: true });
        card.hass = { config: { unit_system: { length: 'km' } } };
        card._createScaleControl(fakeMap);
        expect(scaleSpy).toHaveBeenLastCalledWith({
          metric: true,
          imperial: false,
          maxWidth: 100,
          position: 'bottomleft',
        });

        // Imperial HA instance
        card.hass = { config: { unit_system: { length: 'mi' } } };
        card._createScaleControl(fakeMap);
        expect(scaleSpy).toHaveBeenLastCalledWith({
          metric: false,
          imperial: true,
          maxWidth: 100,
          position: 'bottomleft',
        });

        // Unknown unit system shows both
        card.hass = {};
        card._createScaleControl(fakeMap);
        expect(scaleSpy).toHaveBeenLastCalledWith({
          metric: true,
          imperial: true,
          maxWidth: 100,
          position: 'bottomleft',
        });

        // Explicit object options override unit_system
        card.setConfig({
          x: 51.2,
          y: 3.6,
          scale_ruler: { metric: true, imperial: true, max_width: 150, position: 'bottomright' },
        });
        card.hass = { config: { unit_system: { length: 'km' } } };
        card.scaleControl = card._createScaleControl(fakeMap);
        expect(scaleSpy).toHaveBeenLastCalledWith({
          metric: true,
          imperial: true,
          maxWidth: 150,
          position: 'bottomright',
        });

        // Teardown removes the scale control
        card.map = fakeMap;
        card._teardown();
        expect(mockScaleControl.remove).toHaveBeenCalledTimes(1);
        expect(card.scaleControl).toBeUndefined();

        // Dark-mode CSS rules exist
        expect(MapCard.styles.toString()).toContain('.leaflet-control-scale-line');
      } finally {
        scaleSpy.mockRestore();
      }
    });

    it('implements getGridOptions() for Sections view and respects aspect_ratio / layout styles', () => {
      card.setConfig({ x: 51.2, y: 3.6 });
      expect(card.getGridOptions()).toEqual({
        columns: 'full',
        rows: 4,
        min_columns: 6,
        min_rows: 2,
      });

      card.setConfig({ x: 51.2, y: 3.6, card_size: 6 });
      expect(card.getGridOptions().rows).toBe(6);

      card.setConfig({ x: 51.2, y: 3.6, card_size: 1 });
      expect(card.getGridOptions().rows).toBe(2);

      card.setConfig({ x: 51.2, y: 3.6, card_size: 'auto' });
      expect(card.getGridOptions().rows).toBe(4);
      expect(card._getMapContainerStyle()).toBe('aspect-ratio: 1 / 1;');

      // aspect_ratio drives container style & getCardSize()
      card.setConfig({ x: 51.2, y: 3.6, aspect_ratio: '16:9' });
      expect(card._getMapContainerStyle()).toBe('aspect-ratio: 16 / 9;');
      expect(card.getCardSize()).toBe(3);

      card.setConfig({ x: 51.2, y: 3.6, aspect_ratio: '100%' });
      expect(card._getMapContainerStyle()).toBe('aspect-ratio: 100 / 100;');
      expect(card.getCardSize()).toBe(5);

      // Explicit card_size still overrides getCardSize() when combined with aspect_ratio
      card.setConfig({ x: 51.2, y: 3.6, aspect_ratio: '16:9', card_size: 8 });
      expect(card.getCardSize()).toBe(8);

      // In Sections ("grid") and Panel ("panel") layouts, container fills 100% height
      card.layout = 'grid';
      expect(card._getMapContainerStyle()).toBe('height: 100%;');
      card.layout = 'panel';
      expect(card._getMapContainerStyle()).toBe('height: 100%;');
    });

    it('reports dark map surface for dark-only map_style presets like neon even in light theme', () => {
      card.setConfig({ x: 51.2, y: 3.6, theme_mode: 'light', map_style: 'neon' });
      expect(card._isDarkMode()).toBe(false);
      expect(card._isMapSurfaceDark()).toBe(true);

      card.setConfig({ x: 51.2, y: 3.6, theme_mode: 'light', map_style: 'gray' });
      expect(card._isMapSurfaceDark()).toBe(false);
    });

    it('detects RTL from hass.translationMetadata, mirrors controls/buttons, and exposes card/map/button CSS parts', () => {
      card.setConfig({ x: 51.2, y: 3.6, cluster_markers: true });
      card.hass = {
        language: 'en',
        translationMetadata: { translations: { en: { isRTL: false }, he: { isRTL: true }, ar: { isRTL: true } } },
        states: {},
      };
      expect(card._isRTL()).toBe(false);

      const toggle = jest.fn();
      const setPosition = jest.fn();
      const setRtl = jest.fn();
      card.map = { zoomControl: { setPosition } };
      card.setupNeeded = false;
      card.themeMode = 'light';
      card.shadowRoot.querySelector.mockReturnValue({ classList: { toggle } });
      card.baseLayer = { setDarkMode: jest.fn(), cleanup: jest.fn() };
      card.pluginsRenderService = { render: jest.fn() };
      card.tileLayersService = { render: jest.fn(), setDarkMode: jest.fn(), setRtl };
      card.geoJsonRenderService = { render: jest.fn() };
      card.entitiesRenderService = { render: jest.fn() };
      card.initialViewRenderService = { render: jest.fn() };

      const ltrMarkup = String(card.render());
      expect(ltrMarkup).toContain('part="card"');
      expect(ltrMarkup).toContain('part="map"');
      expect(ltrMarkup).toContain('part="button"');
      expect(card._buttonSideStyle()).toBe('left: 3px;');

      // Switch to Hebrew (RTL)
      card.hass = { ...card.hass, language: 'he' };
      expect(card._isRTL()).toBe(true);
      expect(card._buttonSideStyle()).toBe('right: 3px;');
      card.render();
      expect(toggle).toHaveBeenCalledWith('rtl', true);
      expect(setPosition).toHaveBeenLastCalledWith('topright');
      expect(setRtl).toHaveBeenLastCalledWith(true);

      // Fallback to element dir attribute when translationMetadata is absent
      card.hass = {};
      card.dir = 'rtl';
      expect(card._isRTL()).toBe(true);
      card.dir = 'ltr';
      expect(card._isRTL()).toBe(false);
    });

    it('accepts geo_location_sources without entities and rebuilds when geo_location_sources changes (#70)', () => {
      card.setConfig({ geo_location_sources: ['blitzortung'] });
      expect(card._config.geoLocationSources).toHaveLength(1);
      expect(card._config.geoLocationSources[0].source).toBe('blitzortung');

      card.setupNeeded = false;
      card.map = {};
      card.entitiesRenderService = { reconfigure: jest.fn() };

      // Changing only entities keeps setupNeeded = false
      card.setConfig({ geo_location_sources: ['blitzortung'], entities: ['zone.home'] });
      expect(card.setupNeeded).toBe(false);
      expect(card.entitiesRenderService.reconfigure).toHaveBeenCalledTimes(1);

      // Changing geo_location_sources triggers a rebuild
      card.setConfig({ geo_location_sources: ['all'], entities: ['zone.home'] });
      expect(card.setupNeeded).toBe(true);
    });

    it('accepts filter and wildcard entities and triggers rebuild when filter or wildcards change (#183)', () => {
      card.setConfig({
        entities: ['zone.home', 'person.*'],
        filter: { exclude: ['person.no_track'] },
      });
      expect(card._config.entities.map((e) => e.id)).toEqual(['zone.home']);
      expect(card._config.entityFilter.hasRules).toBe(true);

      card.setupNeeded = false;
      card.map = {};
      card.entitiesRenderService = { reconfigure: jest.fn() };

      // Changing only literal entities reconciles in place
      card.setConfig({
        entities: ['zone.home', 'zone.work', 'person.*'],
        filter: { exclude: ['person.no_track'] },
      });
      expect(card.setupNeeded).toBe(false);
      expect(card.entitiesRenderService.reconfigure).toHaveBeenCalledTimes(1);

      // Changing wildcard entity entry triggers rebuild
      card.setConfig({
        entities: ['zone.home', 'zone.work', { entity: 'person.*', color: 'blue' }],
        filter: { exclude: ['person.no_track'] },
      });
      expect(card.setupNeeded).toBe(true);

      card.setupNeeded = false;
      // Changing filter triggers rebuild
      card.setConfig({
        entities: ['zone.home', 'zone.work', { entity: 'person.*', color: 'blue' }],
        filter: { exclude: ['person.other'] },
      });
      expect(card.setupNeeded).toBe(true);
    });
  });
});
