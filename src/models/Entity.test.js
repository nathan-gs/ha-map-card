// entity.test.js
import Entity, { exportedMarkerParts } from './Entity.js';
import L from 'leaflet';
import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import TimelineEntry from './TimelineEntry.js';
import Logger from '../util/Logger.js';

jest.mock('./Circle.js');
jest.mock('../util/Logger.js');
jest.mock('../configs/EntityConfig.js');
jest.mock('./EntityHistoryManager.js');

describe('Entity class', () => {
  let entityConfig, hass, map, historyService, dateRangeManager, linkedEntityService, darkMode;

  beforeEach(() => {
    entityConfig = {
      id: 'test-entity',
      display: 'state',
      circleConfig: {},
      fixedX: undefined,
      fixedY: undefined,
      fallbackX: 1,
      fallbackY: 1,
      color: 'red',
      size: 20,
      zIndexOffset: 0,
      tapAction: {},
      css: ''
    };
    hass = {
      states: {
        'test-entity': {
          attributes: {
            friendly_name: 'Test Entity',
            entity_picture: null,
            latitude: 40.7128,
            longitude: -74.0060
          }
        },
        hassUrl: jest.fn(url => url)
      },
      formatEntityState: jest.fn().mockReturnValue('ENTITY_STATE')
    };
    map = { addTo: jest.fn() };
    historyService = {};
    dateRangeManager = {};
    linkedEntityService = {};
    darkMode = false;

    L.marker = jest.fn(() => ({
      addTo: jest.fn(),
      setLatLng: jest.fn(),
      remove: jest.fn()
    }));
    L.divIcon = jest.fn(() => ({}));
    L.LatLng = jest.fn((lat, lng) => ({ lat, lng }));
  });

  describe('constructor', () => {
    it('initializes correctly', () => {
      entityConfig.display = 'state';
      const entity = new Entity(entityConfig, hass, map, historyService, dateRangeManager, linkedEntityService, darkMode);

      expect(entity.config).toBe(entityConfig);
      expect(entity.hass).toBe(hass);
      expect(entity.map).toBe(map);
      expect(entity.darkMode).toBe(darkMode);
      expect(entity._currentTitle).toBe('ENTITY_STATE');
      expect(entity.circle).toBeDefined();
      expect(entity.historyManager).toBeDefined();
    });
  });

  describe('getters', () => {
    let entity;

    beforeEach(() => {
      entity = new Entity(entityConfig, hass, map, historyService, dateRangeManager, linkedEntityService, darkMode);
    });

    it('should return the entity id', () => {
      expect(entity.id).toBe('test-entity');
    });

    it('should return the display', () => {
      expect(entity.display).toBe('state');
    });

    it('should return the state for the entity', () => {
      expect(entity.state).toBe("ENTITY_STATE");
    });

    it('should return a picture', () => {
      expect(entity.picture).toBeNull();
    });

    it('should return the friendlyName', () => {
      expect(entity.friendlyName).toBe('Test Entity');
    });

    it('should return the tooltip', () => {
      expect(entity.tooltip).toBe('Test Entity');
    });

    it('should return an icon', () => {
      expect(entity.icon).toBeUndefined();
    });
  });

  describe('title getter', () => {

    it('returns the formatted state when display is state', () => {
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      entityConfig.display = 'state';

      expect(entity.title).toBe('ENTITY_STATE');
    });

    it('returns the friendly name when available', () => {
      hass.states['test-entity'].attributes.friendly_name = 'Friendly Name';
      entityConfig.display = 'marker';

      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(entity.title).toBe('FN');
    });

    it('returns the entity id when friendly name is not available', () => {
      hass.states['test-entity'].attributes.friendly_name = null;
      entityConfig.display = 'marker';

      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);

      expect(entity.title).toBe('TE');
    });

    it('returns the first letter of each word when friendly name is long', () => {
      hass.states['test-entity'].attributes.friendly_name = 'Long Friendly Name';
      entityConfig.display = 'marker';

      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(entity.title).toBe('LFN');
    });

    it('returns the first three letters of the first three words when friendly name is long', () => {
      hass.states['test-entity'].attributes.friendly_name = 'Long Friendly Name With More Words';
      entityConfig.display = 'marker';

      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(entity.title).toBe('LFN');
    });


  });


  describe('latLng getter', () => {
    it('returns fixed coordinates when present', () => {
      entityConfig.fixedX = 10;
      entityConfig.fixedY = 20;
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      const result = entity.latLng;
      
      expect(result.lat).toBe(10);
      expect(result.lng).toBe(20);
    });

    it('supports 0 latitude/longitude for fixed, live, device_tracker, and fallback coordinates', () => {
      entityConfig.fixedX = 0;
      entityConfig.fixedY = 0;
      const fixedEnt = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(fixedEnt.latLng).toEqual({ lat: 0, lng: 0 });

      entityConfig.fixedX = undefined;
      entityConfig.fixedY = undefined;
      hass.states['test-entity'].attributes = { latitude: 0, longitude: 51.5 };
      const liveEnt = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(liveEnt.latLng).toEqual({ lat: 0, lng: 51.5 });

      hass.states['test-entity'].attributes = { device_trackers: ['dt.zero'] };
      hass.states['dt.zero'] = { attributes: { latitude: 51.5, longitude: 0 } };
      const dtEnt = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(dtEnt.latLng).toEqual({ lat: 51.5, lng: 0 });

      hass.states['test-entity'].attributes = {};
      entityConfig.fallbackX = 0;
      entityConfig.fallbackY = 0;
      const fbEnt = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(fbEnt.latLng).toEqual({ lat: 0, lng: 0 });
    });
  
    it('returns state attributes when fixed coordinates are not set', () => {
      hass.states['test-entity'].attributes = { latitude: 30, longitude: 40 };
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      
      expect(entity.latLng.lat).toBe(30);
      expect(entity.latLng.lng).toBe(40);
    });
  
    it('returns from device tracker if no direct attributes', () => {
      hass.states['test-entity'].attributes = {
        device_trackers: ['device1', 'device2']
      };
      hass.states['device1'] = { attributes: {} };
      hass.states['device2'] = { attributes: { latitude: 60, longitude: 70 } };
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(entity.latLng.lat).toBe(60);
      expect(entity.latLng.lng).toBe(70);
    });
  
    it('returns fallback coordinates when no other options available', () => {
      hass.states['test-entity'].attributes = {};
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(entity.latLng.lat).toBe(1);
      expect(entity.latLng.lng).toBe(1);
    });
  
    it('returns null if no coordinates can be found, instead of throwing', () => {
      entityConfig.fallbackX = null;
      entityConfig.fallbackY = null;
      hass.states['test-entity'].attributes = {};

      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      Logger.warn.mockClear();
      expect(entity.latLng).toBeNull();
      expect(entity.latLng).toBeNull();
      expect(Logger.warn).toHaveBeenCalledTimes(1);
    });

    it('keeps the last drawn position when the entity becomes unknown', () => {
      entityConfig.fallbackX = null;
      entityConfig.fallbackY = null;
      hass.states['test-entity'].attributes = { latitude: 30, longitude: 40 };
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      entity._lastSetLatLng = entity.latLng;

      hass.states['test-entity'].attributes = {};
      expect(entity.latLng.lat).toBe(30);
      expect(entity.latLng.lng).toBe(40);
    });

    it('tolerates a missing linked device_tracker', () => {
      entityConfig.fallbackX = null;
      entityConfig.fallbackY = null;
      hass.states['test-entity'].attributes = {
        device_trackers: ['device_tracker.gone']
      };
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      expect(entity.latLng).toBeNull();
    });    

    it('returns the current latLng if set', () => {
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      entity._currentLatLng = { lat: 10, lng: 20 };
      expect(entity.latLng).toEqual({ lat: 10, lng: 20 });
    });

    it("returns the fixedX and fixedY even if current latLng is set", () => {
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      entity._currentLatLng = { lat: 10, lng: 20 };
      entityConfig.fixedX = 30;
      entityConfig.fixedY = 40;
      expect(entity.latLng).toEqual({ lat: 30, lng: 40 });
    });

    it('follows live hass state after hass is replaced', () => {
      entityConfig.fixedX = null;
      entityConfig.fixedY = null;
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);

      expect(entity.latLng.lat).toBe(40.7128);
      expect(entity.latLng.lng).toBe(-74.0060);

      entity.hass = {
        ...hass,
        states: {
          'test-entity': {
            attributes: {
              friendly_name: 'Test Entity',
              latitude: 51.5074,
              longitude: -0.1278
            }
          }
        }
      };

      expect(entity.latLng.lat).toBe(51.5074);
      expect(entity.latLng.lng).toBe(-0.1278);
    });
  })

  describe('react', () => {
    it('updates latLng', () => {
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      entity.react(new TimelineEntry(new Date(), "originalEntity", "entity", { a: { latitude: 50, longitude: 60 } }));
      expect(entity.latLng).toEqual({ lat: 50, lng: 60 });
    });

    it("updates the currentTimelineEntry if the entity matches", () => {
      const entity = new Entity(entityConfig, hass, jest.fn(), jest.fn(), jest.fn(), jest.fn(), false);
      entity.react(new TimelineEntry(new Date(), "test-entity", "test-entity", { a: { latitude: 50, longitude: 60 } }));
      expect(entity.currentTimelineEntry).toBeDefined();
      expect(entity.latLng).toEqual({ lat: 50, lng: 60 });
    });
  });

});

describe('Entity place pill (display: pill)', () => {
  const map = { addTo: jest.fn() };
  const noop = jest.fn();
  const zones = {
    'zone.home': { state: 'zoning', attributes: { friendly_name: 'Home', icon: 'mdi:home' } },
    'zone.extended_family': { state: 'zoning', attributes: { friendly_name: 'Extended Family', icon: 'mdi:account-group' } },
  };

  const makeEntity = (display, state) => {
    const hass = {
      states: {
        ...zones,
        'device_tracker.mom_location': { state, attributes: { friendly_name: 'Mom Location', latitude: 1, longitude: 2 } },
      },
      formatEntityState: jest.fn(s => (s ? s.state : '')),
      hassUrl: jest.fn(u => u),
    };
    const config = {
      id: 'device_tracker.mom_location', display, attribute: '', prefix: '', suffix: '',
      label: null, size: 48, color: 'red', zIndexOffset: 0, tapAction: {}, css: '',
      circleConfig: {}, geoJsonConfig: {}, pillCalloutMinZoom: 15,
    };
    return new Entity(config, hass, map, noop, noop, noop, false);
  };

  it('placeIcon returns the zone icon when in a named zone', () => {
    expect(makeEntity('pill', 'Extended Family').placeIcon).toBe('mdi:account-group');
  });
  it('placeIcon resolves the Home zone from state "home"', () => {
    expect(makeEntity('pill', 'home').placeIcon).toBe('mdi:home');
  });
  it('placeIcon is null when the entity is not in a zone', () => {
    expect(makeEntity('pill', 'not_home').placeIcon).toBeNull();
  });
  it('placeIcon is null when display is not pill, even inside a zone', () => {
    expect(makeEntity('marker', 'Extended Family').placeIcon).toBeNull();
  });
  it('placeName returns the zone friendly name', () => {
    expect(makeEntity('pill', 'Extended Family').placeName).toBe('Extended Family');
  });
  it('tooltip reads "<person> is at <place>" and strips a tracker suffix', () => {
    expect(makeEntity('pill', 'Extended Family').tooltip).toBe('Mom is at Extended Family');
  });
  it('tooltip falls back to the friendly name when not in a zone', () => {
    expect(makeEntity('pill', 'not_home').tooltip).toBe('Mom Location');
  });
  it('tooltip is the friendly name when display is not pill', () => {
    expect(makeEntity('marker', 'Extended Family').tooltip).toBe('Mom Location');
  });

  it('waits for map.whenReady before attaching zoomend for pill markers (#231)', () => {
    let zoom = undefined;
    let readyCallback;
    const pillMap = {
      getZoom: jest.fn(() => zoom),
      whenReady: jest.fn((cb) => { readyCallback = cb; }),
      on: jest.fn(),
      off: jest.fn(),
      addLayer: jest.fn(),
      removeLayer: jest.fn(),
    };
    const entity = makeEntity('pill', 'home');
    entity.map = pillMap;
    entity.createMapMarker = jest.fn(() => ({
      addTo: jest.fn(),
      remove: jest.fn(),
    }));

    entity.setup(null);

    expect(pillMap.on).not.toHaveBeenCalled();
    expect(pillMap.whenReady).toHaveBeenCalledTimes(1);

    // Simulate Leaflet completing initial load at zoom 16 (>= pillCalloutMinZoom 15)
    zoom = 16;
    readyCallback();

    expect(entity.createMapMarker).toHaveBeenCalledTimes(2);
    expect(pillMap.on).toHaveBeenCalledWith('zoomend', entity._onZoomEnd);

    entity.cleanup();
    expect(pillMap.off).toHaveBeenCalledWith('zoomend', expect.any(Function));
  });

  it('forwards updated hass to the live marker element on Entity.update() for badges (#196)', async () => {
    const entity = makeEntity('marker', 'home');
    entity.config.badge = { entity: 'sensor.battery' };
    entity.marker = { setLatLng: jest.fn() };
    entity._markerEl = { hass: entity.hass };
    entity._lastSetLatLng = new L.LatLng(1, 2);
    entity.map = { distance: jest.fn(() => 0) };
    const nextHass = { ...entity.hass, states: { ...entity.hass.states, 'sensor.battery': { state: '80' } } };
    entity.hass = nextHass;

    await entity.update();

    expect(entity._markerEl.hass).toBe(nextHass);
  });

  it('computes rotation from heading_attribute + heading_offset and updates _markerEl (#209)', async () => {
    const entity = makeEntity('icon', 'home');
    entity.config.headingAttribute = 'direction';
    entity.config.headingOffset = 180;
    entity.hass.states['device_tracker.mom_location'].attributes.direction = -45;

    expect(entity.rotation).toBe(135);

    entity.marker = { setLatLng: jest.fn() };
    entity._markerEl = { hass: entity.hass, rotation: null };
    entity._lastSetLatLng = new L.LatLng(1, 2);
    entity.map = { distance: jest.fn(() => 0) };

    await entity.update();
    expect(entity._markerEl.rotation).toBe(135);
  });

  describe('clusterGroup lifecycle (setup, update, cleanup)', () => {
    it('adds marker to clusterGroup on setup() and removes via clusterGroup on cleanup()', () => {
      const entity = makeEntity('marker', 'home');
      const marker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn() };
      entity.createMapMarker = jest.fn(() => marker);
      const clusterGroup = {
        addLayer: jest.fn(),
        hasLayer: jest.fn((m) => m === marker),
        removeLayer: jest.fn(),
      };

      entity.setup(clusterGroup);

      expect(clusterGroup.addLayer).toHaveBeenCalledWith(marker);
      expect(marker.addTo).not.toHaveBeenCalled();

      entity.cleanup(clusterGroup);

      expect(clusterGroup.removeLayer).toHaveBeenCalledWith(marker);
      expect(marker.remove).not.toHaveBeenCalled();
    });

    it('adds marker to clusterGroup when entity recovers coordinates in update()', async () => {
      const entity = makeEntity('marker', 'home');
      delete entity.hass.states['device_tracker.mom_location'].attributes.latitude;
      delete entity.hass.states['device_tracker.mom_location'].attributes.longitude;
      const marker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn() };
      entity.createMapMarker = jest.fn(() => marker);
      entity.map = { distance: jest.fn(() => 0) };
      const clusterGroup = { addLayer: jest.fn(), hasLayer: jest.fn(() => false) };

      entity.setup(clusterGroup);
      expect(entity.marker).toBeUndefined();
      expect(clusterGroup.addLayer).not.toHaveBeenCalled();

      // Coordinates become available later
      entity.hass.states['device_tracker.mom_location'].attributes.latitude = 51.05;
      entity.hass.states['device_tracker.mom_location'].attributes.longitude = 3.72;

      await entity.update(clusterGroup);

      expect(entity.marker).toBe(marker);
      expect(clusterGroup.addLayer).toHaveBeenCalledWith(marker);
      expect(marker.addTo).not.toHaveBeenCalled();
    });

    it('recreates marker inside clusterGroup when state title changes in update()', async () => {
      const entity = makeEntity('state', 'home');
      const firstMarker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn() };
      const secondMarker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn() };
      entity.createMapMarker = jest.fn()
        .mockReturnValueOnce(firstMarker)
        .mockReturnValueOnce(secondMarker);
      entity.map = { distance: jest.fn(() => 0) };
      entity.hass.formatEntityState = jest.fn(() => 'Home');
      const clusterGroup = {
        addLayer: jest.fn(),
        hasLayer: jest.fn((m) => m === firstMarker),
        removeLayer: jest.fn(),
      };

      entity.setup(clusterGroup);
      entity._currentTitle = 'Home';
      expect(clusterGroup.addLayer).toHaveBeenCalledWith(firstMarker);

      entity.hass.formatEntityState = jest.fn(() => 'Work');
      await entity.update(clusterGroup);

      expect(clusterGroup.removeLayer).toHaveBeenCalledWith(firstMarker);
      expect(clusterGroup.addLayer).toHaveBeenCalledWith(secondMarker);
      expect(entity.marker).toBe(secondMarker);
    });

    it('formats 0 meters and updates/preserves distance tooltip across update() and recreation', async () => {
      const entity = makeEntity('state', 'home');
      entity.config.distanceEntity = 'sensor.distance';
      entity.config.distanceUnit = 'km';
      entity.hass.states['sensor.distance'] = { state: '0' };
      entity.hass.formatEntityState = jest.fn(() => 'Home');

      expect(entity.formatDistance(0, 'km')).toBe('0 m');
      expect(entity.formatDistance(0, 'mi')).toBe('0 ft');
      expect(entity.formatDistance(1500, 'km')).toBe('1.5 km');
      expect(entity.formatDistance(1609.344, 'mi')).toBe('1.0 mi');
      expect(entity.formatDistance('', 'km')).toBe('');
      expect(entity.formatDistance(null, 'km')).toBe('');

      const firstMarker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn(), bindTooltip: jest.fn(), setTooltipContent: jest.fn() };
      const secondMarker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn(), bindTooltip: jest.fn(), setTooltipContent: jest.fn() };
      entity.createMapMarker = jest.fn()
        .mockReturnValueOnce(firstMarker)
        .mockReturnValueOnce(secondMarker);
      entity.map = { distance: jest.fn(() => 0) };

      entity.setup();
      entity._currentTitle = 'Home';
      expect(firstMarker.bindTooltip).toHaveBeenCalledTimes(1);
      expect(firstMarker.setTooltipContent).toHaveBeenCalledWith('0 m');

      // Distance changes without marker recreation
      entity.hass.states['sensor.distance'] = { state: '2500' };
      await entity.update();
      expect(firstMarker.setTooltipContent).toHaveBeenLastCalledWith('2.5 km');

      // Marker recreated on title change still has distance tooltip bound & updated
      entity.hass.formatEntityState = jest.fn(() => 'Work');
      entity.hass.states['sensor.distance'] = { state: '400' };
      await entity.update();
      expect(secondMarker.bindTooltip).toHaveBeenCalledTimes(1);
      expect(secondMarker.setTooltipContent).toHaveBeenLastCalledWith('400 m');
    });

    it('attaches pill zoomend listener when a pill entity recovers coordinates in update()', async () => {
      const entity = makeEntity('pill', 'home');
      delete entity.hass.states['device_tracker.mom_location'].attributes.latitude;
      delete entity.hass.states['device_tracker.mom_location'].attributes.longitude;
      const marker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn() };
      entity.createMapMarker = jest.fn(() => marker);
      entity.map = {
        distance: jest.fn(() => 0),
        getZoom: jest.fn(() => 10),
        whenReady: jest.fn((cb) => cb()),
        on: jest.fn(),
        off: jest.fn(),
      };

      entity.setup();
      expect(entity.marker).toBeUndefined();
      expect(entity.map.on).not.toHaveBeenCalled();

      entity.hass.states['device_tracker.mom_location'].attributes.latitude = 51.05;
      entity.hass.states['device_tracker.mom_location'].attributes.longitude = 3.72;
      await entity.update();

      expect(entity.marker).toBe(marker);
      expect(entity.map.on).toHaveBeenCalledWith('zoomend', expect.any(Function));
    });

    it('returns empty string for state and attribute display when entity is missing from hass.states', () => {
      const stateEnt = makeEntity('state', 'home');
      delete stateEnt.hass.states[stateEnt.id];
      stateEnt.hass.formatEntityState = jest.fn(() => { throw new Error('should not be called'); });
      expect(stateEnt.state).toBe('');

      const attrEnt = makeEntity('marker', 'home');
      attrEnt.config.display = 'attribute';
      attrEnt.config.attribute = 'battery';
      delete attrEnt.hass.states[attrEnt.id];
      attrEnt.hass.formatEntityAttributeValue = jest.fn(() => { throw new Error('should not be called'); });
      expect(attrEnt.title).toBe('');
    });

    it('cleans up circle and geoJson layers in cleanup()', () => {
      const entity = makeEntity('marker', 'home');
      const circleRemove = jest.fn();
      const geoJsonRemove = jest.fn();
      entity.circle = { circle: { remove: circleRemove } };
      entity.geoJson = { geoJsonLayer: { remove: geoJsonRemove } };

      entity.cleanup();

      expect(circleRemove).toHaveBeenCalledTimes(1);
      expect(entity.circle.circle).toBeNull();
      expect(geoJsonRemove).toHaveBeenCalledTimes(1);
      expect(entity.geoJson.geoJsonLayer).toBeNull();
    });

    it('skips redundant _markerEl.hass writes, distance tooltip DOM writes, and zoneState scans on unrelated hass ticks', async () => {
      const entity = makeEntity('marker', 'home');
      entity.config.distanceEntity = 'sensor.distance';
      entity.config.distanceUnit = 'km';
      entity.hass.states['sensor.distance'] = { state: '1500' };
      const marker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn(), bindTooltip: jest.fn(), setTooltipContent: jest.fn() };
      const markerEl = {};
      const hassSetter = jest.fn();
      Object.defineProperty(markerEl, 'hass', { set: hassSetter, get: () => entity.hass, configurable: true });
      entity.createMapMarker = jest.fn(() => {
        entity._markerEl = markerEl;
        return marker;
      });
      entity.map = { distance: jest.fn(() => 0) };

      entity.setup();
      expect(marker.setTooltipContent).toHaveBeenCalledTimes(1);

      // Unrelated hass replacement: no badge -> no _markerEl.hass write; same distance -> no setTooltipContent
      entity.hass = { ...entity.hass, states: { ...entity.hass.states, 'sensor.other': { state: '1' } } };
      await entity.update();
      expect(hassSetter).not.toHaveBeenCalled();
      expect(marker.setTooltipContent).toHaveBeenCalledTimes(1);

      // With a badge: only updates _markerEl.hass when badge entity state changes
      entity.config.badge = { entity: 'sensor.batt' };
      entity.hass.states['sensor.batt'] = { state: '80' };
      await entity.update();
      expect(hassSetter).toHaveBeenCalledTimes(1);

      // Same badge state object on next unrelated tick -> no redundant write
      entity.hass = { ...entity.hass, states: { ...entity.hass.states, 'sensor.other': { state: '2' } } };
      await entity.update();
      expect(hassSetter).toHaveBeenCalledTimes(1);

      // New badge state object -> updates _markerEl.hass
      entity.hass = { ...entity.hass, states: { ...entity.hass.states, 'sensor.batt': { state: '79' } } };
      await entity.update();
      expect(hassSetter).toHaveBeenCalledTimes(2);
    });

    it('caches zoneState across unrelated hass updates and updates when entity changes zone', () => {
      const entity = makeEntity('pill', 'Extended Family');
      const first = entity.zoneState;
      expect(first).toBe(entity.hass.states['zone.extended_family']);

      // Replace hass with same zone object reference -> hits fast path
      entity.hass = { ...entity.hass, states: { ...entity.hass.states, 'sensor.unrelated': { state: 'x' } } };
      expect(entity.zoneState).toBe(first);

      // Entity moves to home -> updates cache
      entity.hass = {
        ...entity.hass,
        states: {
          ...entity.hass.states,
          [entity.id]: { ...entity.hass.states[entity.id], state: 'home' },
        },
      };
      expect(entity.zoneState).toBe(entity.hass.states['zone.home']);

      // Entity leaves zone -> clears cache and returns null
      entity.hass = {
        ...entity.hass,
        states: {
          ...entity.hass.states,
          [entity.id]: { ...entity.hass.states[entity.id], state: 'not_home' },
        },
      };
      expect(entity.zoneState).toBeNull();
    });

    it('skips map.distance() when coordinates are identical and skips title re-formatting when entity state is unchanged', () => {
      const entity = makeEntity('state', 'home');
      const formatSpy = jest.fn(() => 'Home');
      entity.hass.formatEntityState = formatSpy;
      const marker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn() };
      entity.createMapMarker = jest.fn(() => marker);
      entity.map = { distance: jest.fn(() => 0) };

      entity.setup();
      entity._currentTitle = 'Home';
      formatSpy.mockClear();

      // First update establishes title cache; same coords skips map.distance()
      entity.update();
      expect(entity.map.distance).not.toHaveBeenCalled();
      expect(formatSpy).toHaveBeenCalledTimes(1);

      // Second update with identical entity state reference skips formatEntityState and map.distance()
      entity.hass = { ...entity.hass, states: { ...entity.hass.states, 'sensor.other': { state: 'x' } } };
      entity.update();
      expect(entity.map.distance).not.toHaveBeenCalled();
      expect(formatSpy).toHaveBeenCalledTimes(1);
    });
    it('updates marker extraCssClasses when setDarkMode() is called', () => {
      const entity = makeEntity('marker', 'home');
      entity._markerEl = { extraCssClasses: '' };
      entity.setDarkMode(true);
      expect(entity.darkMode).toBe(true);
      expect(entity._markerEl.extraCssClasses).toBe('dark');
      entity.setDarkMode(false);
      expect(entity.darkMode).toBe(false);
      expect(entity._markerEl.extraCssClasses).toBe('');
    });

    it('sets generic and per-entity exportparts on the created marker element', () => {
      expect(exportedMarkerParts('person.alice')).toBe(
        'marker, picture, icon, label, badge, marker: marker-person-alice, picture: picture-person-alice, icon: icon-person-alice, label: label-person-alice, badge: badge-person-alice'
      );
      expect(exportedMarkerParts('')).toBe('marker, picture, icon, label, badge');

      const entity = makeEntity('marker', 'home');
      const fakeMarkerEl = { setAttribute: jest.fn() };
      const createElSpy = jest.spyOn(document, 'createElement').mockReturnValueOnce(fakeMarkerEl);
      try {
        entity.createMapMarker();
        expect(fakeMarkerEl.setAttribute).toHaveBeenCalledWith('exportparts', exportedMarkerParts(entity.id));
      } finally {
        createElSpy.mockRestore();
      }
    });
  });
});

describe('Entity templated icon and picture (#134)', () => {
  const baseConfig = {
    circleConfig: {},
    geoJsonConfig: {},
    color: 'red',
    size: 48,
    zIndexOffset: 0,
    tapAction: {},
    css: '',
    positionUpdateThreshold: 10,
    pillCalloutMinZoom: 15,
  };

  it('resolves {{ states(...) }} and {{ state_attr(...) }} templates for icon and picture synchronously and updates marker in place', () => {
    const mockMarker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn(), bindTooltip: jest.fn() };
    const localMap = { distance: jest.fn(() => 0), getZoom: jest.fn(() => 14), whenReady: jest.fn() };
    const localHass = {
      states: {
        'device_tracker.bike': {
          state: 'not_home',
          attributes: { friendly_name: 'Bike', latitude: 51.2, longitude: 3.6, icon: 'mdi:fallback', entity_picture: '/local/fallback.png' },
        },
        'sensor.bike_icon': { state: 'mdi:bicycle', attributes: { pic: '/local/bike_moving.png' } },
      },
      hassUrl: jest.fn((url) => `https://ha.local${url}`),
    };
    const cfg = {
      ...baseConfig,
      id: 'device_tracker.bike',
      display: 'marker',
      icon: "{{ states('sensor.bike_icon') }}",
      picture: "{{ state_attr('sensor.bike_icon', 'pic') }}",
    };

    const entity = new Entity(cfg, localHass, localMap, {}, {}, {}, false);
    expect(entity.icon).toBe('mdi:bicycle');
    expect(entity.picture).toBe('https://ha.local/local/bike_moving.png');

    entity.createMapMarker = jest.fn(() => {
      entity._markerEl = { icon: entity.icon, picture: entity.picture };
      return mockMarker;
    });
    entity.setup();
    expect(entity._markerEl.icon).toBe('mdi:bicycle');
    expect(entity._markerEl.picture).toBe('https://ha.local/local/bike_moving.png');

    // Update sensor state and attribute -> updates marker element without recreating marker
    entity.hass = {
      ...localHass,
      states: {
        ...localHass.states,
        'sensor.bike_icon': { state: 'mdi:bicycle-electric', attributes: { pic: '/local/bike_parked.png' } },
      },
    };
    entity.update();
    expect(entity.createMapMarker).toHaveBeenCalledTimes(1);
    expect(entity._markerEl.icon).toBe('mdi:bicycle-electric');
    expect(entity._markerEl.picture).toBe('https://ha.local/local/bike_parked.png');

    // Empty resolved template falls back to entity attributes
    entity.hass = {
      ...localHass,
      states: {
        ...localHass.states,
        'sensor.bike_icon': { state: '', attributes: {} },
      },
    };
    entity.update();
    expect(entity._markerEl.icon).toBe('mdi:fallback');
    expect(entity._markerEl.picture).toBe('https://ha.local/local/fallback.png');
  });

  it('updates the marker in place when the icon or picture of the entity itself changes', () => {
    const at = (attributes) => ({
      states: { 'sensor.scooter': { state: '50', attributes: { friendly_name: 'Scooter', latitude: 51.2, longitude: 3.6, ...attributes } } },
      hassUrl: jest.fn((url) => `https://ha.local${url}`),
    });
    const localMap = { distance: jest.fn(() => 0), getZoom: jest.fn(() => 14), whenReady: jest.fn() };
    const localHass = at({ icon: 'mdi:battery-50', entity_picture: '/api/1?token=a' });
    const entity = new Entity({ ...baseConfig, id: 'sensor.scooter', display: 'marker' }, localHass, localMap, {}, {}, {}, false);
    entity.createMapMarker = jest.fn(() => {
      entity._markerEl = { icon: entity.icon, picture: entity.picture };
      return { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn(), bindTooltip: jest.fn() };
    });
    entity.setup();
    // History can end in the past, with the attributes of that time
    entity.react(new TimelineEntry(new Date(), 'sensor.scooter', 'sensor.scooter', {
      a: { latitude: 51.2, longitude: 3.6, icon: 'mdi:battery-90', entity_picture: '/api/1?token=old' },
    }));

    entity.hass = at({ icon: 'mdi:battery-40', entity_picture: '/api/1?token=b' });
    entity.update();
    expect(entity.createMapMarker).toHaveBeenCalledTimes(1);
    expect(entity._markerEl).toMatchObject({ icon: 'mdi:battery-40', picture: 'https://ha.local/api/1?token=b' });

    // Nothing to look up again while the entity stays the same
    const sync = jest.spyOn(entity, '_syncMarkerIconAndPicture');
    entity.hass = { ...entity.hass };
    entity.update();
    expect(sync).not.toHaveBeenCalled();
  });

  it('subscribes via HA render_template for full Jinja2 icon/picture templates and unsubscribes on cleanup', async () => {
    const callbacks = [];
    const unsubSpies = [jest.fn(), jest.fn()];
    let callIdx = 0;
    const localMap = { distance: jest.fn(() => 0), getZoom: jest.fn(() => 14), whenReady: jest.fn() };
    const localHass = {
      states: {
        'sensor.elevator': {
          state: 'ACTIVE',
          attributes: { friendly_name: 'Elevator', latitude: 52.5, longitude: 13.4 },
        },
      },
      hassUrl: jest.fn((url) => url),
      connection: {
        subscribeMessage: jest.fn((cb) => {
          callbacks.push(cb);
          return Promise.resolve(unsubSpies[callIdx++]);
        }),
      },
    };
    const cfg = {
      ...baseConfig,
      id: 'sensor.elevator',
      display: 'icon',
      icon: "{% if is_state(entity, 'ACTIVE') %}mdi:elevator{% else %}mdi:elevator-off{% endif %}",
      picture: "{% if is_state(entity, 'ACTIVE') %}/local/ok.png{% else %}/local/err.png{% endif %}",
    };

    const entity = new Entity(cfg, localHass, localMap, {}, {}, {}, false);
    const mockMarker = { addTo: jest.fn(), remove: jest.fn(), setLatLng: jest.fn(), bindTooltip: jest.fn() };
    entity.createMapMarker = jest.fn(() => {
      entity._markerEl = { icon: '', picture: '' };
      return mockMarker;
    });
    entity.setup();

    expect(localHass.connection.subscribeMessage).toHaveBeenCalledTimes(2);
    await Promise.resolve();

    // Deliver icon template result
    callbacks[0]({ result: 'mdi:elevator' });
    expect(entity._markerEl.icon).toBe('mdi:elevator');
    // display: 'icon' keeps picture cleared even when picture template renders
    callbacks[1]({ result: '/local/ok.png' });
    expect(entity._markerEl.picture).toBe('');

    // Deliver updated icon template result
    callbacks[0]({ result: 'mdi:elevator-off' });
    expect(entity._markerEl.icon).toBe('mdi:elevator-off');

    // Cleanup unsubscribes both template subscriptions
    entity.cleanup();
    expect(unsubSpies[0]).toHaveBeenCalledTimes(1);
    expect(unsubSpies[1]).toHaveBeenCalledTimes(1);
  });

  it('respects display mode rules for templated icon/picture in pill and state modes', () => {
    const localMap = { distance: jest.fn(() => 0), getZoom: jest.fn(() => 14), whenReady: jest.fn() };
    const localHass = {
      states: {
        'person.alice': {
          state: 'home',
          attributes: { friendly_name: 'Alice', latitude: 51.2, longitude: 3.6 },
        },
        'zone.home': {
          state: 'zoning',
          attributes: { friendly_name: 'Home', icon: 'mdi:home' },
        },
        'sensor.pic': { state: '/local/alice.png', attributes: {} },
        'sensor.ico': { state: 'mdi:star', attributes: {} },
      },
      hassUrl: jest.fn((url) => url),
      formatEntityState: jest.fn(() => 'home'),
    };

    const pillEntity = new Entity(
      { ...baseConfig, id: 'person.alice', display: 'pill', icon: "{{ states('sensor.ico') }}", picture: "{{ states('sensor.pic') }}" },
      localHass,
      localMap,
      {},
      {},
      {},
      false
    );
    pillEntity._markerEl = { icon: 'old', picture: 'old' };
    pillEntity._syncMarkerIconAndPicture();
    expect(pillEntity._markerEl.icon).toBe('');
    expect(pillEntity._markerEl.picture).toBe('/local/alice.png');

    const stateEntity = new Entity(
      { ...baseConfig, id: 'person.alice', display: 'state', icon: "{{ states('sensor.ico') }}", picture: "{{ states('sensor.pic') }}" },
      localHass,
      localMap,
      {},
      {},
      {},
      false
    );
    stateEntity._markerEl = { icon: 'old', picture: 'old' };
    stateEntity._syncMarkerIconAndPicture();
    expect(stateEntity._markerEl.icon).toBe('');
    expect(stateEntity._markerEl.picture).toBe('');
  });
});