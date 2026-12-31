import EntityHistoryManager from './EntityHistoryManager';
import { LayerGroup } from 'leaflet';
import Entity from './Entity';
import HaHistoryService from '../services/HaHistoryService';
import HaDateRangeService from '../services/HaDateRangeService';
import HaLinkedEntityService from '../services/HaLinkedEntityService';
import HaMapUtilities from '../util/HaMapUtilities';
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';

jest.mock('../util/Logger');
jest.mock('../util/HaMapUtilities');
jest.mock('../services/HaHistoryService');
jest.mock('../services/HaDateRangeService');
jest.mock('../services/HaLinkedEntityService');

describe('EntityHistoryManager', () => {
  let entityHistoryManager;
  let entity;

  beforeEach(() => {
    const entityConfig = { id: 'testEntity', hasHistory: true, usingDateRangeManager: true, historyStart: new Date(), historyEnd: new Date(), historyLineColor: 'blue', gradualOpacity: 0.5, historyShowDots: true, historyShowLines: true }
    const map = { addLayer: jest.fn(), getCenter: () => ({ lat: 0 }), getZoom: () => 20 };
    const hass = { states: { 'testEntity': { attributes: { friendly_name: 'Test Entity' } } } };
    const mockHistoryService = new HaHistoryService();
    const mockDateRangeManager = new HaDateRangeService();
    const mockLinkedEntityService = new HaLinkedEntityService();
    entity = new Entity(entityConfig, hass, map, mockHistoryService, mockDateRangeManager, mockLinkedEntityService, true);
    
    entityHistoryManager = new EntityHistoryManager(entity, mockHistoryService, mockDateRangeManager, mockLinkedEntityService);
    entityHistoryManager.historyLayerGroup = new LayerGroup();
  });

  describe('hasHistory getter', () => {
    it('should return the hasHistory config of the entity', () => {
      expect(entityHistoryManager.hasHistory).toBe(true);
    });
  });

  describe('setup', () => {
    it('should initialize historyLayerGroup and setup listeners if hasHistory is true', () => {
      const spyAddLayer = jest.spyOn(entity.map, 'addLayer');
      entityHistoryManager.setup();
      expect(spyAddLayer).toHaveBeenCalledWith(entityHistoryManager.historyLayerGroup);
      spyAddLayer.mockRestore();
    });
  });

  describe('setupListeners', () => {

    it('should setup listeners for LinkedEntityService for history start and end dates', () => {
      const mockOnStateChange = jest.fn();
      entityHistoryManager.linkedEntityService.onStateChange = mockOnStateChange;

      entityHistoryManager.entity.config.historyStartEntity = 'startEntity';
      entityHistoryManager.entity.config.historyEndEntity = 'endEntity';
      entityHistoryManager.setupListeners();
      
      expect(mockOnStateChange).toHaveBeenCalledTimes(2);
    });

    it('tolerates invalid/unavailable states from historyStartEntity and historyEndEntity', () => {
      const callbacks = {};
      entityHistoryManager.linkedEntityService.onStateChange = jest.fn((ent, cb) => {
        callbacks[ent] = cb;
      });
      HaMapUtilities.getEntityHistoryDate.mockImplementation((val) => {
        if (val === 'unavailable') throw new Error('Invalid date');
        return new Date('2026-01-01T00:00:00Z');
      });
      entityHistoryManager.refreshHistory = jest.fn();
      entityHistoryManager.entity.config.historyStartEntity = 'input_datetime.start';
      entityHistoryManager.entity.config.historyEndEntity = 'input_datetime.end';

      entityHistoryManager.setupListeners();

      expect(() => callbacks['input_datetime.start']('unavailable')).not.toThrow();
      expect(() => callbacks['input_datetime.end']('unavailable')).not.toThrow();
      expect(entityHistoryManager.refreshHistory).not.toHaveBeenCalled();

      callbacks['input_datetime.start']('2026-01-01T00:00:00Z');
      callbacks['input_datetime.end']('2026-01-02T00:00:00Z');
      expect(entityHistoryManager.refreshHistory).toHaveBeenCalledTimes(2);
    });

    it('should not subscribe to history when history is not configured', () => {
      const spySubscribe = jest.spyOn(entityHistoryManager.historyService, 'subscribe');
      entityHistoryManager.entity.config.hasHistory = false;
      entityHistoryManager.entity.config.usingDateRangeManager = false;
      entityHistoryManager.entity.config.historyStart = null;
      entityHistoryManager.entity.config.historyStartEntity = undefined;

      entityHistoryManager.setupListeners();

      expect(spySubscribe).not.toHaveBeenCalled();
      spySubscribe.mockRestore();
    });

    it('should subscribe with the configured start, not a 10s fallback, when history is set', () => {
      const spySubscribe = jest.spyOn(entityHistoryManager.historyService, 'subscribe');
      const start = new Date('2026-01-01T00:00:00Z');
      const end = new Date('2026-01-01T01:00:00Z');
      entityHistoryManager.entity.config.hasHistory = true;
      entityHistoryManager.entity.config.usingDateRangeManager = false;
      entityHistoryManager.entity.config.historyStart = start;
      entityHistoryManager.entity.config.historyEnd = end;
      entityHistoryManager.entity.config.historyStartEntity = undefined;

      entityHistoryManager.setupListeners();

      expect(spySubscribe).toHaveBeenCalledWith(
        entity.id,
        start,
        end,
        expect.any(Function),
        undefined
      );
      spySubscribe.mockRestore();
    });
  });

  describe('setHistoryDates', () => {
    it('should update currentHistoryStart and currentHistoryEnd', () => {
      const start = new Date('2023-01-01');
      const end = new Date('2023-12-31');
      entityHistoryManager.setHistoryDates(start, end);
      expect(entityHistoryManager.currentHistoryStart).toEqual(start);
      expect(entityHistoryManager.currentHistoryEnd).toEqual(end);
    });
  });

  describe('refreshHistory', () => {
    it('should clear layers and subscribe to history', () => {
      const spyClearLayers = jest.spyOn(entityHistoryManager.historyLayerGroup, 'clearLayers');
      const spySubscribe = jest.spyOn(entityHistoryManager.historyService, 'subscribe');
      
      entityHistoryManager.refreshHistory();
      
      expect(spyClearLayers).toHaveBeenCalled();
      expect(spySubscribe).toHaveBeenCalled();
      
      spyClearLayers.mockRestore();
      spySubscribe.mockRestore();
    });
  });

  describe('subscribeHistory', () => {
    it('should create new EntityHistory and call subscribe on historyService', () => {
      const spySubscribe = jest.spyOn(entityHistoryManager.historyService, 'subscribe');
      entityHistoryManager.subscribeHistory(new Date(), new Date());
      expect(spySubscribe).toHaveBeenCalledWith(entity.id, expect.any(Date), expect.any(Date), expect.any(Function), undefined);
      spySubscribe.mockRestore();
    });

    it('should not call historyService when history is not configured', () => {
      const spySubscribe = jest.spyOn(entityHistoryManager.historyService, 'subscribe');
      entityHistoryManager.entity.config.hasHistory = false;
      entityHistoryManager.subscribeHistory(new Date(), new Date());
      expect(spySubscribe).not.toHaveBeenCalled();
      spySubscribe.mockRestore();
    });

    it('should pass historyColorGradient to EntityHistory (#166)', () => {
      const gradient = { mode: 'relative', getColorForTimestamp: jest.fn() };
      entityHistoryManager.entity.config.historyColorGradient = gradient;
      entityHistoryManager.subscribeHistory(new Date(), new Date());
      expect(entityHistoryManager.history.colorGradient).toBe(gradient);
    });
  });

  describe('lineWeight', () => {
    // At the equator and zoom 20 a pixel is 0.1493 m
    it('should default to 3 px and pass through a width in pixels', () => {
      expect(entityHistoryManager.lineWeight()).toBe(3);
      entity.config.historyLineWidth = 5;
      expect(entityHistoryManager.lineWeight()).toBe(5);
    });

    it('should convert a width in meters to pixels at the current zoom', () => {
      entity.config.historyLineWidth = '1.5 m';
      expect(entityHistoryManager.lineWeight()).toBeCloseTo(10.05, 2);
      entity.config.historyLineWidth = '0.01m';
      expect(entityHistoryManager.lineWeight()).toBe(1);
    });
  });

  describe('update', () => {
    it('should update markers if history exists', () => {
      entityHistoryManager.historyLayerGroup.clearLayers = jest.fn();
      entityHistoryManager.history = { setWeight: jest.fn(), update: jest.fn(() => [[{ addTo: jest.fn() }]])};
      entityHistoryManager.update();
      expect(entityHistoryManager.history.update).toHaveBeenCalled();
    });

    it('should wait for a zoom in progress to end', () => {
      HaMapUtilities.isZooming.mockReturnValueOnce(true);
      entity.map.once = jest.fn();
      entityHistoryManager.history = { update: jest.fn(() => []) };

      entityHistoryManager.update();

      expect(entityHistoryManager.history.update).not.toHaveBeenCalled();
      expect(entity.map.once).toHaveBeenCalledWith('zoomend', entityHistoryManager.update, entityHistoryManager);
    });
  });

  describe('react', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      entityHistoryManager.history = { react: jest.fn() };
      entityHistoryManager.update = jest.fn();
      entity.react = jest.fn();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should debounce update() with a 100ms delay', () => {
      const entry = { originalEntityId: entity.id };

      entityHistoryManager.react(entry);
      expect(entityHistoryManager.update).not.toHaveBeenCalled();

      jest.advanceTimersByTime(99);
      expect(entityHistoryManager.update).not.toHaveBeenCalled();

      jest.advanceTimersByTime(1);
      expect(entityHistoryManager.update).toHaveBeenCalledTimes(1);
    });

    it('should debounce rapid react() calls into a single update()', () => {
      const entry = { originalEntityId: entity.id };

      entityHistoryManager.react(entry);
      jest.advanceTimersByTime(50);
      entityHistoryManager.react(entry);
      jest.advanceTimersByTime(50);
      entityHistoryManager.react(entry);
      jest.advanceTimersByTime(101);

      expect(entityHistoryManager.update).toHaveBeenCalledTimes(1);
    });

    it('should cancel pending debounced update and detach zoomend listener on cleanup()', () => {
      entity.map.off = jest.fn();
      const entry = { originalEntityId: entity.id };
      entityHistoryManager.react(entry);

      entityHistoryManager.cleanup();
      jest.advanceTimersByTime(200);

      expect(entityHistoryManager.update).not.toHaveBeenCalled();
      expect(entity.map.off).toHaveBeenCalledWith('zoomend', entityHistoryManager.update, entityHistoryManager);
      expect(entityHistoryManager.historyLayerGroup).toBeNull();
      expect(entityHistoryManager.history).toBeNull();
    });
    it('ignores late react() entries arriving after cleanup()', () => {
      entityHistoryManager.cleanup();
      expect(() => entityHistoryManager.react({ originalEntityId: entity.id })).not.toThrow();
      expect(entity.react).not.toHaveBeenCalled();
    });
  });

  describe('cleanup', () => {
    it('removes its listeners from the date range and linked entity services', () => {
      const remove = { range: jest.fn(), start: jest.fn(), end: jest.fn() };
      entityHistoryManager.dateRangeManager.onDateRangeChange = jest.fn(() => remove.range);
      entityHistoryManager.linkedEntityService.onStateChange = jest.fn((id) => remove[id]);
      entity.config.historyStartEntity = 'start';
      entity.config.historyEndEntity = 'end';
      entityHistoryManager.setupListeners();

      entityHistoryManager.cleanup();
      entityHistoryManager.cleanup();

      expect(remove.range).toHaveBeenCalledTimes(1);
      expect(remove.start).toHaveBeenCalledTimes(1);
      expect(remove.end).toHaveBeenCalledTimes(1);
    });
  });

  describe('update guard', () => {
    it('does nothing when historyLayerGroup is null', () => {
      entityHistoryManager.historyLayerGroup = null;
      entityHistoryManager.history = { update: jest.fn(() => []) };
      entityHistoryManager.update();
      expect(entityHistoryManager.history.update).not.toHaveBeenCalled();
    });
  });
});