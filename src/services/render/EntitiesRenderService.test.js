import FocusFollowConfig from "../../configs/FocusFollowConfig";
import GeoLocationSourceConfig from "../../configs/GeoLocationSourceConfig";
import EntityFilterConfig from "../../configs/EntityFilterConfig";
import EntitiesRenderService from "./EntitiesRenderService";
import L, { LatLng, latLng } from "leaflet";
import Entity from "../../models/Entity";
import EntityConfig from "../../configs/EntityConfig";
import HaMapUtilities from "../../util/HaMapUtilities";
import Logger from "../../util/Logger";
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

describe("EntitiesRenderService", () => {
  describe("reconfigure", () => {
    let service, hass, clusterGroup;

    const config = (id, color = 'red') => new EntityConfig({ entity: id, color }, {});
    const existingEntity = (id) => ({ id, hass: {}, cleanup: jest.fn() });

    beforeEach(() => {
      hass = { states: {} };
      clusterGroup = {};
      service = new EntitiesRenderService({
        map: {},
        hass: {},
        focusFollowConfig: new FocusFollowConfig('none'),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
      });
      service.markerClusterGroup = clusterGroup;
      jest.spyOn(Entity.prototype, 'setup').mockImplementation(() => {});
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('keeps unchanged entities and gives them the current hass snapshot', () => {
      const kept = existingEntity('geo_location.kept');
      service.entities = [kept];
      const nextConfigs = [config(kept.id)];

      service.reconfigure(nextConfigs, hass);

      expect(service.entities).toEqual([kept]);
      expect(service.entities[0]).toBe(kept);
      expect(kept.hass).toBe(hass);
      expect(kept.cleanup).not.toHaveBeenCalled();
      expect(Entity.prototype.setup).not.toHaveBeenCalled();
      expect(service.hass).toBe(hass);
      expect(service.entityConfigs).toBe(nextConfigs);
    });

    it('cleans up and recreates an entity whose style changed', () => {
      const changed = existingEntity('geo_location.restyled');
      service.entities = [changed];
      const nextConfig = config(changed.id, 'yellow');

      service.reconfigure([nextConfig], hass, new Set([changed.id]));

      expect(changed.cleanup).toHaveBeenCalledTimes(1);
      expect(changed.cleanup).toHaveBeenCalledWith(clusterGroup);
      expect(service.entities).toHaveLength(1);
      expect(service.entities[0]).toBeInstanceOf(Entity);
      expect(service.entities[0]).not.toBe(changed);
      expect(service.entities[0].config).toBe(nextConfig);
      expect(service.entities[0].hass).toBe(hass);
      expect(Entity.prototype.setup).toHaveBeenCalledWith(clusterGroup);
      expect(changed.cleanup.mock.invocationCallOrder[0]).toBeLessThan(
        Entity.prototype.setup.mock.invocationCallOrder[0]
      );
    });

    it('cleans up removed entities while leaving kept entities alive', () => {
      const kept = existingEntity('geo_location.kept');
      const removed = existingEntity('geo_location.removed');
      service.entities = [kept, removed];

      service.reconfigure([config(kept.id)], hass, new Set([removed.id]));

      expect(removed.cleanup).toHaveBeenCalledTimes(1);
      expect(removed.cleanup).toHaveBeenCalledWith(clusterGroup);
      expect(kept.cleanup).not.toHaveBeenCalled();
      expect(service.entities).toEqual([kept]);
    });

    it('creates added entities with current hass and preserves the new entity order', () => {
      const kept = existingEntity('geo_location.kept');
      service.entities = [kept];
      const addedConfig = config('geo_location.added');

      service.reconfigure([addedConfig, config(kept.id)], hass, new Set([addedConfig.id]));

      expect(service.entities.map(entity => entity.id)).toEqual([addedConfig.id, kept.id]);
      expect(service.entities[0]).toBeInstanceOf(Entity);
      expect(service.entities[0].config).toBe(addedConfig);
      expect(service.entities[0].hass).toBe(hass);
      expect(service.entities[1]).toBe(kept);
      expect(Entity.prototype.setup).toHaveBeenCalledTimes(1);
      expect(Entity.prototype.setup).toHaveBeenCalledWith(clusterGroup);
    });

    it('cleans up all entities when the new list is empty', () => {
      const first = existingEntity('geo_location.first');
      const second = existingEntity('geo_location.second');
      service.entities = [first, second];

      service.reconfigure([], hass);

      expect(first.cleanup).toHaveBeenCalledWith(clusterGroup);
      expect(second.cleanup).toHaveBeenCalledWith(clusterGroup);
      expect(service.entities).toEqual([]);
      expect(service.entityConfigs).toEqual([]);
    });

    it('skips a failed replacement without discarding healthy entities', () => {
      const changed = existingEntity('geo_location.restyled');
      const kept = existingEntity('geo_location.kept');
      service.entities = [changed, kept];
      Entity.prototype.setup.mockImplementationOnce(() => { throw new Error('Missing entity'); });
      jest.spyOn(Logger, 'error').mockImplementation(() => {});
      const warning = jest.spyOn(HaMapUtilities, 'renderWarningOnMap').mockImplementation(() => {});

      service.reconfigure([config(changed.id), config(kept.id)], hass, new Set([changed.id]));

      expect(changed.cleanup).toHaveBeenCalledWith(clusterGroup);
      expect(service.entities).toEqual([kept]);
      expect(kept.hass).toBe(hass);
      expect(warning).toHaveBeenCalledWith(service.map, expect.stringContaining(changed.id));
    });

    it('suppresses map warning when ignore_if_unavailable is true (#133)', () => {
      Entity.prototype.setup.mockImplementationOnce(() => { throw new Error('Missing entity'); });
      jest.spyOn(Logger, 'error').mockImplementation(() => {});
      const warning = jest.spyOn(HaMapUtilities, 'renderWarningOnMap').mockImplementation(() => {});

      const silentConfig = new EntityConfig({ entity: 'sensor.missing', ignore_if_unavailable: true }, {});
      service.reconfigure([silentConfig], hass, new Set(['sensor.missing']));

      expect(service.entities).toEqual([]);
      expect(warning).not.toHaveBeenCalled();
    });
  });

  describe("render", () => {
    it("should have a method", () => {
      expect(new EntitiesRenderService().render).toBeDefined();
    });

    it('refreshes hass on every entity before updating it', async () => {
      const oldHass = { states: {} };
      const newHass = { states: { 'geo_location.strike': { state: 'new' } } };
      const service = new EntitiesRenderService({ map: {}, hass: oldHass, focusFollowConfig: new FocusFollowConfig('none') });
      service.markerClusterGroup = {};
      const entities = [0, 1].map(() => ({
        hass: oldHass,
        update: jest.fn(function () { expect(this.hass).toBe(newHass); }),
      }));
      service.entities = entities;

      await service.render(newHass);

      expect(service.hass).toBe(newHass);
      entities.forEach(entity => {
        expect(entity.hass).toBe(newHass);
        expect(entity.update).toHaveBeenCalledWith(service.markerClusterGroup);
      });
    });

    it('uses stored hass when render is called without an argument', async () => {
      const hass = { states: {} };
      const service = new EntitiesRenderService({ map: {}, hass, focusFollowConfig: new FocusFollowConfig('none') });
      const entity = { hass: {}, update: jest.fn() };
      service.entities = [entity];

      await service.render();

      expect(entity.hass).toBe(hass);
      expect(service.hass).toBe(hass);
      expect(entity.update).toHaveBeenCalled();
    });

    it('moves a live marker with no history messages or configuration changes', async () => {
      const id = 'geo_location.strike';
      const oldHass = {
        states: { [id]: { attributes: { latitude: 1, longitude: 2 } } },
      };
      const newHass = {
        states: { [id]: { attributes: { latitude: 3, longitude: 4 } } },
      };
      const map = { distance: jest.fn().mockReturnValue(1000) };
      const service = new EntitiesRenderService({ map, hass: oldHass, focusFollowConfig: new FocusFollowConfig('none') });
      const entity = new Entity(new EntityConfig({ entity: id }, {}), oldHass, map, {}, {}, {}, false);
      entity.marker = { setLatLng: jest.fn() };
      entity._lastSetLatLng = new LatLng(1, 2);
      service.entities = [entity];
      expect(entity.config.hasHistory).toBe(false);
      expect(entity.currentTimelineEntry).toBeUndefined();

      await service.render(newHass);

      expect(entity.marker.setLatLng).toHaveBeenCalledWith(new LatLng(3, 4));
      expect(entity._lastSetLatLng).toEqual(new LatLng(3, 4));
    });
  });

  describe("setup", () => {
    it("should have a method", () => {
      expect(new EntitiesRenderService().setup).toBeDefined();
    });
  });

  describe("setInitialView", () => {
    it("With 2 Latlngs", () => {
      const map = {
        setView: jest.fn(),
        fitBounds: jest.fn(),
        once: jest.fn(),
      };
      const hass = {};
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
      });

      // Test data
      const testData = [
        [1.1, 2.1],
        [ 2.1, 3.1],
        [ 1.7, -4.9]
      ];
      entitiesRenderService.entities = testDataToMarker(testData);

      entitiesRenderService.setInitialView();
      expect(map.fitBounds).toHaveBeenCalledWith({"_northEast": {"lat": 2.2, "lng": 3.9000000000000004}, "_southWest": {"lat": 1, "lng": -5.7}});
    });
  });

  describe("updateInitialView", () => {
    it("in case of no entities with focusOnFit", () => {
      const map = {
        setView: jest.fn(),
        fitBounds: jest.fn(),
        _loaded: true,
        getBounds: jest.fn().mockReturnValue({contains: jest.fn().mockReturnValue(true)}),
      };
      const hass = {};
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass,
        focusFollowConfig: new FocusFollowConfig("refocus"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
      });

      // Test data
      const testData = [
        [1.1, 2.1],
        [ 2.1, 3.1],
        [ 1.7, -4.9]
      ];

      entitiesRenderService.entities = testDataToMarker(testData, false);
      entitiesRenderService.updateInitialView();
      expect(map.fitBounds).not.toHaveBeenCalled();
      
  });

  it("in case of FocusFollow.isNone", () => {
    const map = {
      setView: jest.fn(),
      fitBounds: jest.fn(),
      _loaded: true,
      getBounds: jest.fn().mockReturnValue({contains: jest.fn().mockReturnValue(true)}),
    };
    const focusFollow = new FocusFollowConfig("contains");
    const hass = {};
    const entitiesRenderService = new EntitiesRenderService({
      map,
      hass,
      focusFollowConfig: focusFollow,
      linkedEntityService: {},
      dateRangeManager: {},
      historyService: {},
      isDarkMode: true,
    });

    // Test data
    const testData = [
      [1.1, 2.1],
      [ 2.1, 3.1],
      [ 1.7, -4.9]
    ];

    entitiesRenderService.entities = testDataToMarker(testData);
    entitiesRenderService.updateInitialView();
    expect(map.fitBounds).not.toHaveBeenCalled();
  });

  it("in case of FocusFollow.isContains", () => {
    const map = {
      setView: jest.fn(),
      fitBounds: jest.fn(),
      _loaded: true,
      getBounds: jest.fn().mockReturnValue({contains: jest.fn().mockReturnValue(true)}),
    };
    const focusFollow = new FocusFollowConfig("contains");
    const hass = {};
    const entitiesRenderService = new EntitiesRenderService({
      map,
      hass,
      focusFollowConfig: focusFollow,
      linkedEntityService: {},
      dateRangeManager: {},
      historyService: {},
      isDarkMode: true,
    });

    // Test data
    const testData = [
      [1.1, 2.1],
      [ 2.1, 3.1],
      [ 1.7, -4.9]
    ];

    entitiesRenderService.entities = testDataToMarker(testData);
    entitiesRenderService.updateInitialView();
    expect(map.fitBounds).not.toHaveBeenCalled();
  });

  it("in case of FocusFollow.isContains and bounds not contains", () => {
    const map = {
      setView: jest.fn(),
      fitBounds: jest.fn(),
      _loaded: true,
      getBounds: jest.fn().mockReturnValue({contains: jest.fn().mockReturnValue(false)}),
      once: jest.fn(),
    };
    const focusFollow = new FocusFollowConfig("contains");
    const hass = {};
    const entitiesRenderService = new EntitiesRenderService({
      map,
      hass,
      focusFollowConfig: focusFollow,
      linkedEntityService: {},
      dateRangeManager: {},
      historyService: {},
      isDarkMode: true,
    });

    // Test data
    const testData = [
      [1.1, 2.1],
      [ 2.1, 3.1],
      [ 1.7, -4.9]
    ];

    entitiesRenderService.entities = testDataToMarker(testData);
    entitiesRenderService.updateInitialView();
    expect(map.fitBounds).toHaveBeenCalled();
  });

  it("in case of FocusFollow.isRefocus", () => {
    const map = {
      setView: jest.fn(),
      fitBounds: jest.fn(),
      _loaded: true,
      getBounds: jest.fn().mockReturnValue({contains: jest.fn().mockReturnValue(true)}),
      once: jest.fn(),
    };
    const focusFollow = new FocusFollowConfig("refocus");
    const hass = {};
    const entitiesRenderService = new EntitiesRenderService({
      map,
      hass,
      focusFollowConfig: focusFollow,
      linkedEntityService: {},
      dateRangeManager: {},
      historyService: {},
      isDarkMode: true,
    });

    // Test data
    const testData = [
      [1.1, 2.1],
      [ 2.1, 3.1],
      [ 1.7, -4.9]
    ];

    entitiesRenderService.entities = testDataToMarker(testData);
    entitiesRenderService.updateInitialView();
    expect(map.fitBounds).toHaveBeenCalled();
  });

  describe("follow pause", () => {
    function createMapWithListeners() {
      const handlers = {};
      const onceHandlers = {};
      const map = {
        setView: jest.fn(),
        fitBounds: jest.fn(),
        _loaded: true,
        getBounds: jest.fn().mockReturnValue({ contains: jest.fn().mockReturnValue(true) }),
        on: jest.fn((event, handler) => { handlers[event] = handler; }),
        once: jest.fn((event, handler) => { onceHandlers[event] = handler; }),
        off: jest.fn(),
      };
      return { map, handlers, onceHandlers };
    }

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("registers pause/resume listeners when focus_follow is set and pause is configured", () => {
      const { map } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });

      entitiesRenderService.setup();

      expect(map.on).toHaveBeenCalledWith('mousedown', expect.any(Function));
      expect(map.on).toHaveBeenCalledWith('dragstart', expect.any(Function));
      expect(map.on).toHaveBeenCalledWith('zoomstart', expect.any(Function));
      expect(map.on).toHaveBeenCalledWith('mouseup', expect.any(Function));
      expect(map.on).toHaveBeenCalledWith('dragend', expect.any(Function));
      expect(map.on).toHaveBeenCalledWith('zoomend', expect.any(Function));
    });

    it("does not register listeners when focus_follow is none", () => {
      const { map } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("none", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });

      entitiesRenderService.setup();

      expect(map.on).not.toHaveBeenCalled();
    });

    it("does not register listeners when no pause is configured", () => {
      const { map } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus");
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });

      entitiesRenderService.setup();

      expect(map.on).not.toHaveBeenCalled();
    });

    it("skips fitBounds while follow is paused", () => {
      const { map } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });

      const testData = [
        [1.1, 2.1],
        [2.1, 3.1],
      ];
      entitiesRenderService.entities = testDataToMarker(testData);
      entitiesRenderService.isFollowPaused = true;

      entitiesRenderService.updateInitialView();

      expect(map.fitBounds).not.toHaveBeenCalled();
    });

    it("re-fits the view immediately once the pause timeout elapses, without waiting for an entity update", () => {
      const { map, handlers } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();
      entitiesRenderService.entities = testDataToMarker([
        [1.1, 2.1],
        [2.1, 3.1],
      ]);

      handlers.dragstart();
      handlers.dragend();
      expect(map.fitBounds).not.toHaveBeenCalled();

      jest.advanceTimersByTime(5000);

      expect(entitiesRenderService.isFollowPaused).toBe(false);
      expect(map.fitBounds).toHaveBeenCalled();
    });

    it("pauses on drag start and resumes after the configured timeout on drag end", () => {
      const { map, handlers } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();

      handlers.dragstart();
      expect(entitiesRenderService.isFollowPaused).toBe(true);

      handlers.dragend();
      expect(entitiesRenderService.isFollowPaused).toBe(true);

      jest.advanceTimersByTime(5000);
      expect(entitiesRenderService.isFollowPaused).toBe(false);
    });

    it("extends the pause if interaction happens again before the timeout elapses", () => {
      const { map, handlers } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();

      handlers.dragstart();
      handlers.dragend();

      jest.advanceTimersByTime(4000);
      handlers.mousedown();
      handlers.mouseup();

      jest.advanceTimersByTime(4000);
      expect(entitiesRenderService.isFollowPaused).toBe(true);

      jest.advanceTimersByTime(1000);
      expect(entitiesRenderService.isFollowPaused).toBe(false);
    });

    it("ignores interaction events fired by its own auto-fit", () => {
      const { map, handlers } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();

      entitiesRenderService._isAutoFitting = true;
      handlers.zoomstart();

      expect(entitiesRenderService.isFollowPaused).toBe(false);
    });

    it("clears the pending resume timer on cleanup", () => {
      const { map, handlers } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();

      handlers.dragstart();
      handlers.dragend();
      entitiesRenderService.cleanup();

      jest.advanceTimersByTime(5000);
      expect(entitiesRenderService.isFollowPaused).toBe(true);
    });

    it("removes the pause/resume listeners on cleanup", () => {
      const { map } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();

      entitiesRenderService.cleanup();

      expect(map.off).toHaveBeenCalledWith('mousedown', expect.any(Function));
      expect(map.off).toHaveBeenCalledWith('dragstart', expect.any(Function));
      expect(map.off).toHaveBeenCalledWith('zoomstart', expect.any(Function));
      expect(map.off).toHaveBeenCalledWith('mouseup', expect.any(Function));
      expect(map.off).toHaveBeenCalledWith('dragend', expect.any(Function));
      expect(map.off).toHaveBeenCalledWith('zoomend', expect.any(Function));
    });

    it("does not treat its own animated auto-fit as a user interaction until the animation settles", () => {
      const { map, handlers, onceHandlers } = createMapWithListeners();
      const focusFollow = new FocusFollowConfig("refocus", 5);
      const entitiesRenderService = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: true,
        clusterMarkers: false,
      });
      entitiesRenderService.setup();
      entitiesRenderService.entities = testDataToMarker([
        [1.1, 2.1],
        [2.1, 3.1],
      ]);

      // Programmatic refocus: fitBounds animates, so zoomend fires asynchronously
      // well after this call returns, while _isAutoFitting is still true.
      entitiesRenderService.updateInitialView();
      expect(map.fitBounds).toHaveBeenCalledTimes(1);
      expect(entitiesRenderService._isAutoFitting).toBe(true);

      // zoomstart/zoomend caused by our own animation must be ignored.
      handlers.zoomstart();
      handlers.zoomend();
      expect(entitiesRenderService.isFollowPaused).toBe(false);
      expect(entitiesRenderService._followPauseTimer).toBeNull();

      // Only once the animation actually completes (moveend) do we stop guarding.
      onceHandlers.moveend();
      expect(entitiesRenderService._isAutoFitting).toBe(false);

      // A genuine user-triggered zoom afterwards is tracked normally and does
      // not cause a self-triggered refocus loop.
      handlers.zoomend();
      expect(entitiesRenderService._followPauseTimer).not.toBeNull();
    });

    it("includes history trace points in fit bounds when focus_include_history is enabled (#135)", () => {
      const map = { fitBounds: jest.fn(), once: jest.fn() };
      const focusFollow = new FocusFollowConfig("refocus", 0, true);
      const service = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
      });
      service.entities = [{
        latLng: new LatLng(10, 20),
        config: { focusOnFit: true },
        historyManager: {
          history: {
            entries: [
              { latitude: 1, longitude: 2 },
              { latitude: 30, longitude: 40 },
            ],
          },
        },
      }];

      service.updateInitialView();

      expect(map.fitBounds).toHaveBeenCalledTimes(1);
      const bounds = map.fitBounds.mock.calls[0][0];
      expect(bounds.contains(latLng(1, 2))).toBe(true);
      expect(bounds.contains(latLng(10, 20))).toBe(true);
      expect(bounds.contains(latLng(30, 40))).toBe(true);
    });

    it("keeps map centered and adjusts zoom only when focus_follow is 'zoom' with optional focus_radius (#140)", () => {
      const map = {
        getBoundsZoom: jest.fn(() => 14),
        setView: jest.fn(),
        once: jest.fn(),
        distance: jest.fn((a, b) => (b.lat === 50 ? 999999 : 500)),
      };
      const focusFollow = new FocusFollowConfig("zoom", 0, false, 1000);
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: { x: 10, y: 20 },
      });
      service.entities = [
        { latLng: new LatLng(10.01, 20.02), config: { focusOnFit: true } },
        { latLng: new LatLng(50, 50), config: { focusOnFit: true } }, // outside focus_radius
      ];

      service.updateInitialView();

      expect(map.getBoundsZoom).toHaveBeenCalledTimes(1);
      const bounds = map.getBoundsZoom.mock.calls[0][0];
      expect(bounds.contains(latLng(10.01, 20.02))).toBe(true);
      expect(bounds.contains(latLng(9.99, 19.98))).toBe(true); // mirrored symmetrically around (10, 20)
      expect(bounds.contains(latLng(50, 50))).toBe(false); // excluded by focus_radius
      expect(map.setView).toHaveBeenCalledWith([10, 20], 14);
    });
  });

  describe("setInitialView zoom cap (#271)", () => {
    it("passes maxZoom to fitBounds when zoom is explicitly configured", () => {
      const map = { fitBounds: jest.fn(), once: jest.fn() };
      const service = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: { zoom: 12, hasExplicitZoom: true },
      });
      service.entities = testDataToMarker([[51.5, 4.5]]);

      service.setInitialView();

      expect(map.fitBounds).toHaveBeenCalledWith(expect.any(Object), { maxZoom: 12 });
    });

    it("caps single-point bounds at default zoom when zoom is not explicitly configured", () => {
      const map = { fitBounds: jest.fn(), once: jest.fn() };
      const service = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: { zoom: 12, hasExplicitZoom: false },
      });
      service.entities = testDataToMarker([[51.5, 4.5]]);

      service.setInitialView();

      expect(map.fitBounds).toHaveBeenCalledWith(expect.any(Object), { maxZoom: 12 });
    });

    it("does not cap multi-point fitBounds when zoom is not explicitly configured", () => {
      const map = { fitBounds: jest.fn(), once: jest.fn() };
      const service = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: { zoom: 12, hasExplicitZoom: false },
      });
      service.entities = testDataToMarker([[51.5, 4.5], [51.6, 4.6]]);

      service.setInitialView();

      expect(map.fitBounds).toHaveBeenCalledWith(expect.any(Object));
    });
  });

  describe("clustering setup and toggleClustering", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("creates a markerClusterGroup during setup when clusterMarkers is enabled", () => {
      const fakeClusterGroup = { addLayer: jest.fn(), clearLayers: jest.fn() };
      const clusterSpy = jest.spyOn(L, "markerClusterGroup").mockReturnValue(fakeClusterGroup);
      const map = { addLayer: jest.fn(), on: jest.fn(), off: jest.fn() };
      const setupSpy = jest.spyOn(Entity.prototype, "setup").mockImplementation(() => {});
      const entityCfg = new EntityConfig({ entity: "person.alice" }, {});
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [entityCfg],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: true,
      });

      service.setup();

      expect(clusterSpy).toHaveBeenCalledWith({
        showCoverageOnHover: false,
        removeOutsideVisibleBounds: false,
      });
      expect(map.addLayer).toHaveBeenCalledWith(fakeClusterGroup);
      expect(service.markerClusterGroup).toBe(fakeClusterGroup);
      expect(setupSpy).toHaveBeenCalledWith(fakeClusterGroup);
      expect(service.entities).toHaveLength(1);
    });

    it("does not create a markerClusterGroup during setup when clusterMarkers is disabled", () => {
      const clusterSpy = jest.spyOn(L, "markerClusterGroup");
      const map = { addLayer: jest.fn(), on: jest.fn(), off: jest.fn() };
      const setupSpy = jest.spyOn(Entity.prototype, "setup").mockImplementation(() => {});
      const entityCfg = new EntityConfig({ entity: "person.alice" }, {});
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [entityCfg],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });

      service.setup();

      expect(clusterSpy).not.toHaveBeenCalled();
      expect(map.addLayer).not.toHaveBeenCalled();
      expect(service.markerClusterGroup).toBeUndefined();
      expect(setupSpy).toHaveBeenCalledWith(undefined);
    });

    it("moves markers between map and markerClusterGroup on toggleClustering()", () => {
      const fakeClusterGroup = { addLayer: jest.fn(), clearLayers: jest.fn() };
      jest.spyOn(L, "markerClusterGroup").mockReturnValue(fakeClusterGroup);
      const markerA = { addTo: jest.fn() };
      const markerB = { addTo: jest.fn() };
      const mapLayers = new Set([markerA, markerB]);
      const map = {
        addLayer: jest.fn((layer) => mapLayers.add(layer)),
        removeLayer: jest.fn((layer) => mapLayers.delete(layer)),
        hasLayer: jest.fn((layer) => mapLayers.has(layer)),
      };
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      service.entities = [{ marker: markerA }, { marker: markerB }, { marker: null }];

      // Enable clustering
      service.toggleClustering();
      expect(service.clusterMarkers).toBe(true);
      expect(service.markerClusterGroup).toBe(fakeClusterGroup);
      expect(map.addLayer).toHaveBeenCalledWith(fakeClusterGroup);
      expect(map.removeLayer).toHaveBeenCalledWith(markerA);
      expect(map.removeLayer).toHaveBeenCalledWith(markerB);
      expect(fakeClusterGroup.addLayer).toHaveBeenCalledWith(markerA);
      expect(fakeClusterGroup.addLayer).toHaveBeenCalledWith(markerB);

      // Disable clustering
      service.toggleClustering();
      expect(service.clusterMarkers).toBe(false);
      expect(fakeClusterGroup.clearLayers).toHaveBeenCalledTimes(1);
      expect(map.removeLayer).toHaveBeenCalledWith(fakeClusterGroup);
      expect(service.markerClusterGroup).toBeNull();
      expect(markerA.addTo).toHaveBeenCalledWith(map);
      expect(markerB.addTo).toHaveBeenCalledWith(map);
    });
  });

  describe("_createEntity error handling and render isolation", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("skips unavailable entities silently when ignore_if_unavailable is true", () => {
      jest.spyOn(Entity.prototype, "setup").mockImplementation(() => {
        throw new Error("Entity missing");
      });
      const warnSpy = jest.spyOn(HaMapUtilities, "renderWarningOnMap").mockImplementation(() => {});
      const errSpy = jest.spyOn(Logger, "error").mockImplementation(() => {});
      const entityCfg = new EntityConfig({ entity: "person.gone", ignore_if_unavailable: true }, {});
      const service = new EntitiesRenderService({
        map: {},
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [entityCfg],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });

      service.setup();

      expect(service.entities).toEqual([]);
      expect(warnSpy).not.toHaveBeenCalled();
      expect(errSpy).not.toHaveBeenCalled();
    });

    it("continues updating remaining entities when one entity throws in render()", async () => {
      const errSpy = jest.spyOn(Logger, "error").mockImplementation(() => {});
      const failing = { id: "person.bad", update: jest.fn(() => { throw new Error("boom"); }) };
      const healthy = { id: "person.good", update: jest.fn() };
      const service = new EntitiesRenderService({
        map: {},
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      service.entities = [failing, healthy];

      await service.render({ states: { updated: true } });

      expect(errSpy).toHaveBeenCalledWith("Entity: person.bad failed to update", expect.any(Error));
      expect(healthy.update).toHaveBeenCalledTimes(1);
    });
  });

  describe("follow pause listeners and cleanup", () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it("pauses follow on user interaction, ignores auto-fit events, resumes after timeout, and cleans up", () => {
      const handlers = {};
      const map = {
        on: jest.fn((ev, cb) => { handlers[ev] = cb; }),
        off: jest.fn(),
        fitBounds: jest.fn(),
        once: jest.fn(),
      };
      const focusFollow = new FocusFollowConfig("contains", 5);
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: focusFollow,
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      const updateSpy = jest.spyOn(service, "updateInitialView").mockImplementation(() => {});

      service.setup();

      expect(map.on).toHaveBeenCalledWith("mousedown", expect.any(Function));
      expect(map.on).toHaveBeenCalledWith("dragstart", expect.any(Function));
      expect(map.on).toHaveBeenCalledWith("zoomstart", expect.any(Function));
      expect(map.on).toHaveBeenCalledWith("mouseup", expect.any(Function));
      expect(map.on).toHaveBeenCalledWith("dragend", expect.any(Function));
      expect(map.on).toHaveBeenCalledWith("zoomend", expect.any(Function));

      // Auto-fitting events are ignored
      service._isAutoFitting = true;
      handlers.dragstart();
      expect(service.isFollowPaused).toBe(false);
      handlers.dragend();
      expect(service._followPauseTimer).toBeNull();

      // User drag pauses follow, then resumes after pauseMilliseconds
      service._isAutoFitting = false;
      handlers.dragstart();
      expect(service.isFollowPaused).toBe(true);
      handlers.dragend();
      expect(service._followPauseTimer).not.toBeNull();

      jest.advanceTimersByTime(5000);
      expect(service.isFollowPaused).toBe(false);
      expect(service._followPauseTimer).toBeNull();
      expect(updateSpy).toHaveBeenCalledTimes(1);

      // Cleanup removes all listeners, cancels any pending timer, and cleans up entities
      const entityCleanup = jest.fn();
      service.entities = [{ cleanup: entityCleanup }];
      handlers.zoomstart();
      handlers.zoomend();
      expect(service._followPauseTimer).not.toBeNull();
      service.cleanup();
      expect(service._followPauseTimer).toBeNull();
      expect(map.off).toHaveBeenCalledTimes(6);
      expect(entityCleanup).toHaveBeenCalledWith(service.markerClusterGroup);
    });

    it("updates entity._clusterGroup when toggleClustering enables and disables clustering", () => {
      const mockClusterGroup = {
        addLayer: jest.fn(),
        clearLayers: jest.fn(),
      };
      const clusterSpy = jest.spyOn(L, 'markerClusterGroup').mockReturnValue(mockClusterGroup);
      const map = {
        addLayer: jest.fn(),
        removeLayer: jest.fn(),
        hasLayer: jest.fn(() => true),
      };
      const service = new EntitiesRenderService({
        map,
        hass: {},
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      const marker = { addTo: jest.fn() };
      const entity = { marker, _clusterGroup: null };
      service.entities = [entity];

      service.toggleClustering();
      expect(service.clusterMarkers).toBe(true);
      expect(entity._clusterGroup).toBe(mockClusterGroup);
      expect(mockClusterGroup.addLayer).toHaveBeenCalledWith(marker);

      map.hasLayer.mockReturnValue(false);
      service.toggleClustering();
      expect(service.clusterMarkers).toBe(false);
      expect(entity._clusterGroup).toBeNull();
      expect(marker.addTo).toHaveBeenCalledWith(map);
      clusterSpy.mockRestore();
    });

    it("catches rejected promises from async entity.update() without unhandled rejection", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      try {
        const service = new EntitiesRenderService({
          map: {},
          hass: { states: {} },
          focusFollowConfig: new FocusFollowConfig("none"),
          entityConfigs: [],
          linkedEntityService: {},
          dateRangeManager: {},
          historyService: {},
          isDarkMode: false,
          clusterMarkers: false,
        });
        service.entities = [
          { id: "person.bad", update: jest.fn(() => Promise.reject(new Error("async boom"))) },
        ];

        await service.render({ states: {} });
        await Promise.resolve();
        await Promise.resolve();
        expect(service.entities[0].update).toHaveBeenCalledTimes(1);
        expect(errorSpy).toHaveBeenCalledWith("Entity: person.bad failed to update", expect.any(Error));
      } finally {
        errorSpy.mockRestore();
      }
    });

    it("falls back to focusCenter x/y when focusCenter.entity has no coordinates", () => {
      const hass = { states: { "person.noloc": { attributes: {} } } };
      const service = new EntitiesRenderService({
        map: {},
        hass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: {
          entity: "person.noloc",
          x: 51.05,
          y: 3.72,
        },
      });

      expect(service._resolveFocusCenter()).toEqual([51.05, 3.72]);
    });

    it("skips redundant updateInitialView() calls in render() when no tracked entity moved", async () => {
      const map = { fitBounds: jest.fn(), once: jest.fn() };
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("refocus"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      const ent = {
        id: "person.a",
        config: { focusOnFit: true },
        latLng: new LatLng(10, 20),
        update: jest.fn(),
      };
      service.entities = [ent];

      await service.render({ states: {} });
      expect(map.fitBounds).toHaveBeenCalledTimes(1);

      // Unrelated hass update with same coordinates -> skipped
      await service.render({ states: { "sensor.unrelated": { state: "1" } } });
      expect(map.fitBounds).toHaveBeenCalledTimes(1);

      // Entity moves -> triggers updateInitialView()
      ent.latLng = new LatLng(11, 21);
      await service.render({ states: {} });
      expect(map.fitBounds).toHaveBeenCalledTimes(2);
    });

    it("detects history changes in _computeFollowViewKey even when entry count is unchanged", async () => {
      const map = { fitBounds: jest.fn(), once: jest.fn() };
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("refocus", 0, true),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      const ent = {
        id: "person.a",
        config: { focusOnFit: true },
        latLng: new LatLng(10, 20),
        historyManager: {
          history: {
            entries: [
              { latitude: 10, longitude: 20, timestamp: 1000 },
              { latitude: 10.5, longitude: 20.5, timestamp: 2000 },
            ],
          },
        },
        update: jest.fn(),
      };
      service.entities = [ent];

      await service.render({ states: {} });
      expect(map.fitBounds).toHaveBeenCalledTimes(1);

      // Different day with the exact same number of entries -> must re-fit
      ent.historyManager.history.entries = [
        { latitude: 12, longitude: 22, timestamp: 86400000 },
        { latitude: 12.5, longitude: 22.5, timestamp: 86401000 },
      ];
      await service.render({ states: {} });
      expect(map.fitBounds).toHaveBeenCalledTimes(2);
    });

    it("supports manual pause/resume toggle without timer overriding manual pause (#273)", async () => {
      const handlers = {};
      const map = {
        on: jest.fn((ev, cb) => { handlers[ev] = cb; }),
        off: jest.fn(),
        fitBounds: jest.fn(),
        once: jest.fn((ev, cb) => { if (ev === "moveend") cb(); }),
      };
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("refocus", 5),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });
      const ent = {
        id: "person.a",
        config: { focusOnFit: true },
        latLng: new LatLng(10, 20),
        update: jest.fn(),
      };
      service.setup();
      service.entities = [ent];

      // Initial render fits
      await service.render({ states: {} });
      expect(map.fitBounds).toHaveBeenCalledTimes(1);

      // Pause manually
      expect(service.toggleFollowPause()).toBe(true);
      expect(service.isFollowManuallyPaused).toBe(true);
      expect(service.isFollowEffectivelyPaused).toBe(true);

      // Entity moves while manually paused -> no refit
      ent.latLng = new LatLng(11, 21);
      await service.render({ states: {} });
      expect(map.fitBounds).toHaveBeenCalledTimes(1);

      // User pans/zooms while manually paused -> timer must NOT unpause
      handlers.dragstart();
      handlers.dragend();
      jest.advanceTimersByTime(10000);
      expect(service.isFollowManuallyPaused).toBe(true);
      expect(map.fitBounds).toHaveBeenCalledTimes(1);

      // Resume manually -> immediately re-fits
      expect(service.toggleFollowPause()).toBe(false);
      expect(service.isFollowManuallyPaused).toBe(false);
      expect(service.isFollowPaused).toBe(false);
      expect(map.fitBounds).toHaveBeenCalledTimes(2);
    });

    it("resets _isAutoFitting in runAutoFit on moveend and if the callback throws (#273)", () => {
      let moveEndCb = null;
      const map = {
        once: jest.fn((ev, cb) => { if (ev === "moveend") moveEndCb = cb; }),
        off: jest.fn(),
      };
      const service = new EntitiesRenderService({
        map,
        hass: { states: {} },
        focusFollowConfig: new FocusFollowConfig("refocus", 5),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
      });

      let insideFlag = false;
      service.runAutoFit(() => {
        insideFlag = service._isAutoFitting;
      });
      expect(insideFlag).toBe(true);
      expect(service._isAutoFitting).toBe(true);
      moveEndCb();
      expect(service._isAutoFitting).toBe(false);

      expect(() => service.runAutoFit(() => { throw new Error("fail"); })).toThrow("fail");
      expect(service._isAutoFitting).toBe(false);
      expect(map.off).toHaveBeenCalledWith("moveend", expect.any(Function));
    });
  });

  describe("geo_location_sources (#70)", () => {
    it("discovers matching geo_location entities on setup and dynamically adds/removes them on render", async () => {
      const createdIds = [];
      const cleanedIds = [];
      const mockMap = { addLayer: jest.fn(), off: jest.fn() };
      const initialHass = {
        states: {
          "zone.home": { state: "zoning", attributes: { latitude: 51.0, longitude: 3.0 } },
          "geo_location.strike_1": { state: "10", attributes: { source: "blitzortung", latitude: 51.1, longitude: 3.1 } },
          "geo_location.quake_1": { state: "50", attributes: { source: "usgs_earthquakes_feed", latitude: 52.0, longitude: 4.0 } },
        },
      };
      const staticCfg = new EntityConfig("zone.home", { historyStart: null, historyEnd: "now" });
      const sources = [
        new GeoLocationSourceConfig({ source: "blitzortung", display: "icon", color: "yellow", size: 16 }),
      ];

      const service = new EntitiesRenderService({
        map: mockMap,
        hass: initialHass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [staticCfg],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: null,
        geoLocationSources: sources,
        entityDefaults: { historyStart: null, historyEnd: "now" },
      });
      service._createEntity = jest.fn((cfg) => {
        createdIds.push(cfg.id);
        return {
          id: cfg.id,
          config: cfg,
          hass: service.hass,
          latLng: new LatLng(51.1, 3.1),
          update: jest.fn(),
          cleanup: jest.fn(() => cleanedIds.push(cfg.id)),
        };
      });

      service.setup();
      expect(service.entities.map((e) => e.id)).toEqual(["zone.home", "geo_location.strike_1"]);
      expect(service.entities[1].config.color).toBe("yellow");
      expect(service.entities[1].config.display).toBe("icon");
      expect(service.entities[1].config.size).toBe(16);

      // Re-rendering with the exact same states reference does no work
      await service.render(initialHass);
      expect(createdIds).toEqual(["zone.home", "geo_location.strike_1"]);

      // A new lightning strike arrives and the old one expires
      const nextHass = {
        states: {
          "zone.home": initialHass.states["zone.home"],
          "geo_location.strike_2": { state: "8", attributes: { source: "blitzortung", latitude: 51.2, longitude: 3.2 } },
        },
      };
      await service.render(nextHass);
      expect(service.entities.map((e) => e.id)).toEqual(["zone.home", "geo_location.strike_2"]);
      expect(cleanedIds).toEqual(["geo_location.strike_1"]);

      // Unchanged strike_2 is NOT recreated on subsequent state changes
      const strike2Ref = service.entities[1];
      await service.render({
        states: {
          ...nextHass.states,
          "sensor.unrelated": { state: "42", attributes: {} },
        },
      });
      expect(service.entities[1]).toBe(strike2Ref);

      service.cleanup();
      expect(cleanedIds).toContain("geo_location.strike_2");
      expect(service._dynamicGeoEntities.size).toBe(0);
    });

    it("gives explicit entities precedence over geo_location_sources and supports 'all' + reconfigure", () => {
      const mockMap = { addLayer: jest.fn(), off: jest.fn() };
      const hass = {
        states: {
          "geo_location.strike_1": { state: "10", attributes: { source: "blitzortung", latitude: 51.1, longitude: 3.1 } },
          "geo_location.quake_1": { state: "50", attributes: { source: "usgs", latitude: 52.0, longitude: 4.0 } },
        },
      };
      const overrideCfg = new EntityConfig({ entity: "geo_location.strike_1", color: "red" }, { historyStart: null, historyEnd: "now" });
      const sources = [new GeoLocationSourceConfig("all")];

      const service = new EntitiesRenderService({
        map: mockMap,
        hass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [overrideCfg],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: null,
        geoLocationSources: sources,
        entityDefaults: { historyStart: null, historyEnd: "now" },
      });
      service._createEntity = jest.fn((cfg) => ({
        id: cfg.id,
        config: cfg,
        hass: service.hass,
        update: jest.fn(),
        cleanup: jest.fn(),
      }));

      service.setup();
      // strike_1 appears once with explicit red config; quake_1 is discovered via 'all'
      expect(service.entities.map((e) => e.id)).toEqual(["geo_location.strike_1", "geo_location.quake_1"]);
      expect(service.entities[0].config.color).toBe("red");

      // Reconfigure removes static override for strike_1 -> strike_1 is picked up dynamically
      service.reconfigure([], hass, new Set(["geo_location.strike_1"]));
      expect(service.entities.map((e) => e.id)).toEqual(["geo_location.quake_1", "geo_location.strike_1"]);
    });
  });

  describe("wildcard and filter include/exclude (#183)", () => {
    it("discovers matching entities on setup, excludes filtered ones, and dynamically syncs on render", async () => {
      const cleanedIds = [];
      const mockMap = { addLayer: jest.fn(), off: jest.fn() };
      const initialHass = {
        states: {
          "person.alice": { state: "home", attributes: { latitude: 51.0, longitude: 3.0 } },
          "person.bob": { state: "away", attributes: { latitude: 51.1, longitude: 3.1 } },
          "person.no_track": { state: "home", attributes: { latitude: 51.2, longitude: 3.2 } },
          "sensor.hft_1_ha_2_status": { state: "ACTIVE", attributes: { latitude: 52.5, longitude: 13.4 } },
        },
      };
      const explicitAlice = new EntityConfig({ entity: "person.alice", color: "purple" }, { historyStart: null, historyEnd: "now" });
      const filter = new EntityFilterConfig(
        {
          include: [
            { entity: "person.*", color: "blue" },
            { entity: "sensor.hft_*_ha_*_status", display: "icon", icon: "mdi:elevator", color: "green" },
          ],
          exclude: ["person.no_track"],
        }
      );

      const service = new EntitiesRenderService({
        map: mockMap,
        hass: initialHass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [explicitAlice],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: null,
        geoLocationSources: [],
        entityDefaults: { historyStart: null, historyEnd: "now" },
        entityFilter: filter,
      });
      service._createEntity = jest.fn((cfg) => ({
        id: cfg.id,
        config: cfg,
        hass: service.hass,
        latLng: new LatLng(51.0, 3.0),
        update: jest.fn(),
        cleanup: jest.fn(() => cleanedIds.push(cfg.id)),
      }));

      service.setup();
      // Explicit person.alice keeps purple; person.bob gets blue; sensor gets green; person.no_track is excluded
      expect(service.entities.map((e) => e.id)).toEqual([
        "person.alice",
        "person.bob",
        "sensor.hft_1_ha_2_status",
      ]);
      expect(service.entities[0].config.color).toBe("purple");
      expect(service.entities[1].config.color).toBe("blue");
      expect(service.entities[2].config.color).toBe("green");
      expect(service.entities[2].config.icon).toBe("mdi:elevator");

      const bobRef = service.entities[1];

      // New matching entity appears, old sensor disappears
      const nextHass = {
        states: {
          "person.alice": initialHass.states["person.alice"],
          "person.bob": initialHass.states["person.bob"],
          "person.charlie": { state: "home", attributes: { latitude: 51.3, longitude: 3.3 } },
          "person.no_track": initialHass.states["person.no_track"],
        },
      };
      await service.render(nextHass);
      expect(service.entities.map((e) => e.id)).toEqual(["person.alice", "person.bob", "person.charlie"]);
      // Unchanged person.bob was NOT recreated
      expect(service.entities[1]).toBe(bobRef);
      expect(cleanedIds).toEqual(["sensor.hft_1_ha_2_status"]);

      // Removing explicit person.alice via reconfigure allows filter rule to pick up person.alice
      service.reconfigure([], nextHass, new Set(["person.alice"]));
      expect(service.entities.map((e) => e.id)).toEqual(["person.bob", "person.charlie", "person.alice"]);
      expect(service.entities.find((e) => e.id === "person.alice").config.color).toBe("blue");

      service.cleanup();
      expect(service._filteredEntities.size).toBe(0);
      expect(cleanedIds).toContain("person.bob");
      expect(cleanedIds).toContain("person.charlie");
    });

    it("composes geo_location_sources and entityFilter without duplicating geo_location entities", () => {
      const mockMap = { addLayer: jest.fn(), off: jest.fn() };
      const hass = {
        states: {
          "geo_location.strike_1": { state: "10", attributes: { source: "blitzortung", latitude: 51.1, longitude: 3.1 } },
          "person.bob": { state: "home", attributes: { latitude: 51.2, longitude: 3.2 } },
        },
      };
      const sources = [new GeoLocationSourceConfig({ source: "blitzortung", color: "yellow" })];
      const filter = new EntityFilterConfig({ include: ["geo_location.*", { entity: "person.*", color: "blue" }] });
      const service = new EntitiesRenderService({
        map: mockMap,
        hass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: null,
        geoLocationSources: sources,
        entityDefaults: { historyStart: null, historyEnd: "now" },
        entityFilter: filter,
      });
      service._createEntity = jest.fn((cfg) => ({
        id: cfg.id,
        config: cfg,
        hass: service.hass,
        update: jest.fn(),
        cleanup: jest.fn(),
      }));

      service.setup();
      expect(service.entities.map((e) => e.id)).toEqual(["geo_location.strike_1", "person.bob"]);
      expect(service.entities[0].config.color).toBe("yellow");
      expect(service.entities[1].config.color).toBe("blue");
    });
  });

  describe("per-entity and card-level conditions", () => {
    it("filters entities on setup and dynamically hides/shows them on render without recreating unchanged markers", async () => {
      const cleanedIds = [];
      const mockMap = { addLayer: jest.fn(), off: jest.fn() };
      const initialHass = {
        states: {
          "person.alice": { state: "home", attributes: { latitude: 51.0, longitude: 3.0, battery_level: 90 } },
          "person.bob": { state: "not_home", attributes: { latitude: 51.1, longitude: 3.1, battery_level: 15 } },
          "device_tracker.car": { state: "not_home", attributes: { latitude: 51.2, longitude: 3.2, speed: 50 } },
        },
      };
      const configs = [
        new EntityConfig("person.alice", { historyStart: null, historyEnd: "now" }),
        new EntityConfig("person.bob", { historyStart: null, historyEnd: "now" }),
        new EntityConfig({
          entity: "device_tracker.car",
          conditions: [{ condition: "numeric_state", attribute: "speed", above: 20 }],
        }, { historyStart: null, historyEnd: "now" }),
      ];
      // Card-level condition: hide entities that are at "home"
      const cardConditions = [{ condition: "state", state_not: "home" }];

      const service = new EntitiesRenderService({
        map: mockMap,
        hass: initialHass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: configs,
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: null,
        geoLocationSources: [],
        entityDefaults: { historyStart: null, historyEnd: "now" },
        entityFilter: null,
        conditions: cardConditions,
      });
      service._createEntity = jest.fn((cfg) => ({
        id: cfg.id,
        config: cfg,
        hass: service.hass,
        latLng: new LatLng(51.0, 3.0),
        update: jest.fn(),
        cleanup: jest.fn(() => cleanedIds.push(cfg.id)),
      }));

      service.setup();
      // alice is home (hidden by card condition); bob and moving car are visible
      expect(service.entities.map((e) => e.id)).toEqual(["person.bob", "device_tracker.car"]);
      const bobRef = service.entities[0];

      // Alice leaves home -> appears; car stops (speed 0) -> hidden & cleaned up; bob untouched
      const nextHass = {
        states: {
          "person.alice": { state: "not_home", attributes: { latitude: 51.0, longitude: 3.0, battery_level: 90 } },
          "person.bob": { state: "not_home", attributes: { latitude: 51.1, longitude: 3.1, battery_level: 15 } },
          "device_tracker.car": { state: "not_home", attributes: { latitude: 51.2, longitude: 3.2, speed: 0 } },
        },
      };
      await service.render(nextHass);
      expect(service.entities.map((e) => e.id)).toEqual(["person.alice", "person.bob"]);
      expect(service.entities[1]).toBe(bobRef);
      expect(cleanedIds).toEqual(["device_tracker.car"]);

      // Car starts moving again -> re-created
      const thirdHass = {
        states: {
          ...nextHass.states,
          "device_tracker.car": { state: "not_home", attributes: { latitude: 51.2, longitude: 3.2, speed: 40 } },
        },
      };
      await service.render(thirdHass);
      expect(service.entities.map((e) => e.id)).toEqual(["person.alice", "person.bob", "device_tracker.car"]);
    });

    it("applies card-level and rule-level conditions to geo_location_sources and entityFilter entities", async () => {
      const mockMap = { addLayer: jest.fn(), off: jest.fn() };
      const initialHass = {
        states: {
          "geo_location.strike_close": { state: "5", attributes: { source: "blitzortung", latitude: 51.1, longitude: 3.1 } },
          "geo_location.strike_far": { state: "80", attributes: { source: "blitzortung", latitude: 52.1, longitude: 4.1 } },
          "person.alice": { state: "home", attributes: { latitude: 51.0, longitude: 3.0 } },
          "person.bob": { state: "not_home", attributes: { latitude: 51.2, longitude: 3.2 } },
        },
      };
      const sources = [
        new GeoLocationSourceConfig({
          source: "blitzortung",
          conditions: [{ condition: "numeric_state", below: 25 }],
        }),
      ];
      const filter = new EntityFilterConfig({
        include: [
          {
            entity: "person.*",
            conditions: [{ condition: "state", state_not: "home" }],
          },
        ],
      });
      const service = new EntitiesRenderService({
        map: mockMap,
        hass: initialHass,
        focusFollowConfig: new FocusFollowConfig("none"),
        entityConfigs: [],
        linkedEntityService: {},
        dateRangeManager: {},
        historyService: {},
        isDarkMode: false,
        clusterMarkers: false,
        focusCenter: null,
        geoLocationSources: sources,
        entityDefaults: { historyStart: null, historyEnd: "now" },
        entityFilter: filter,
        conditions: [],
      });
      service._createEntity = jest.fn((cfg) => ({
        id: cfg.id,
        config: cfg,
        hass: service.hass,
        update: jest.fn(),
        cleanup: jest.fn(),
      }));

      service.setup();
      expect(service.entities.map((e) => e.id)).toEqual(["geo_location.strike_close", "person.bob"]);

      // Alice leaves home -> appears via filter rule
      await service.render({
        states: {
          ...initialHass.states,
          "person.alice": { state: "not_home", attributes: { latitude: 51.0, longitude: 3.0 } },
        },
      });
      expect(service.entities.map((e) => e.id)).toEqual(["geo_location.strike_close", "person.bob", "person.alice"]);
    });

    it("reacts to screen media_query changes and removes matchMedia listeners on cleanup", () => {
      const origMatchMedia = window.matchMedia;
      let matches = false;
      let changeListener = null;
      const removeEventListener = jest.fn();
      window.matchMedia = jest.fn(() => ({
        get matches() { return matches; },
        addEventListener: jest.fn((ev, cb) => { if (ev === "change") changeListener = cb; }),
        removeEventListener,
      }));

      try {
        const mockMap = { addLayer: jest.fn(), off: jest.fn() };
        const cfg = new EntityConfig({
          entity: "person.alice",
          conditions: [{ condition: "screen", media_query: "(min-width: 800px)" }],
        }, { historyStart: null, historyEnd: "now" });
        const service = new EntitiesRenderService({
          map: mockMap,
          hass: { states: { "person.alice": { state: "home", attributes: { latitude: 51, longitude: 3 } } } },
          focusFollowConfig: new FocusFollowConfig("none"),
          entityConfigs: [cfg],
          linkedEntityService: {},
          dateRangeManager: {},
          historyService: {},
          isDarkMode: false,
          clusterMarkers: false,
        });
        service._createEntity = jest.fn((c) => ({
          id: c.id,
          config: c,
          update: jest.fn(),
          cleanup: jest.fn(),
        }));

        service.setup();
        expect(service.entities).toHaveLength(0);

        matches = true;
        changeListener();
        expect(service.entities.map((e) => e.id)).toEqual(["person.alice"]);

        service.cleanup();
        expect(removeEventListener).toHaveBeenCalledWith("change", changeListener);
      } finally {
        window.matchMedia = origMatchMedia;
      }
    });
  });
});

function testDataToMarker(testData, focusOnFit = true) {
  return testData.map((data) => {
    return {     
      latLng: new LatLng(data[0], data[1]),
      config: {
        focusOnFit: focusOnFit,
      },
    };
  });
}});
