import { describe, it, beforeEach, afterEach, expect, jest } from '@jest/globals';
import L from "leaflet";
import LayerConfig from "../configs/LayerConfig";
import LayerWithHistory from "./LayerWithHistory";  
import HaUrlResolveService from "../services/HaUrlResolveService.js";
import HaLinkedEntityService from "../services/HaLinkedEntityService.js";
import HaDateRangeService from "../services/HaDateRangeService.js";

jest.mock('../services/HaUrlResolveService.js');
jest.mock('../services/HaLinkedEntityService.js');
jest.mock('../services/HaDateRangeService.js');



describe("LayerWithHistory", () => {
  let mockMap, mockUrlResolver, mockLinkedEntityService, mockDateRangeManager, mockConfig;

  beforeEach(() => {
    mockMap = L.map(document.createElement('div')).setView([51.05, 3.72], 12);
    jest.spyOn(mockMap, 'addLayer');
    mockUrlResolver = new HaUrlResolveService();
    mockUrlResolver.resolveUrl.mockImplementation((url) => url);
    mockLinkedEntityService = new HaLinkedEntityService();
    mockDateRangeManager = new HaDateRangeService();
    mockConfig = {
      historyForceMidnight: true,
      historyProperty: 'TIME',
      historySource: 'auto',
      url: 'test-url',
      historyStart: { entity: 'history_entity' },
      historySourceSuffix: 'suffix',
      options: {}
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("should have a constructor", () => {
    expect(LayerWithHistory).toBeDefined();
  });

  it("should have a render method", () => {
    expect(new LayerWithHistory('tile', new LayerConfig(), {}, {}, {}, {} ).render).toBeDefined();
  });

  it('should if historyForceMidnight is set, set options to midnight without mutating caller Date', () => {
    const layerWithHistory = new LayerWithHistory('wms', mockConfig, mockMap, mockUrlResolver, mockLinkedEntityService, mockDateRangeManager);
    const date = new Date('2023-10-05T14:48:00Z');
    layerWithHistory.updateLayer(date);

    expect(layerWithHistory.options.TIME).toBe('2023-10-05T00:00:00.000Z');
    expect(date.getUTCHours()).toBe(14);
    expect(date.getUTCMinutes()).toBe(48);
  });

  it('should handle fixed historyStart and custom historySource in render()', () => {
    const fixedConfig = {
      historyForceMidnight: false,
      historyProperty: 'TIME',
      historySource: 'auto',
      url: 'test-url',
      historyStart: '2023-10-05T14:00:00Z',
      options: {},
    };
    const fixedLayer = new LayerWithHistory('tile', fixedConfig, mockMap, mockUrlResolver, mockLinkedEntityService, null);
    fixedLayer.updateLayer = jest.fn();
    fixedLayer.render();
    expect(fixedLayer.updateLayer).toHaveBeenCalledWith(new Date('2023-10-05T14:00:00Z'));

    const customConfig = {
      historyForceMidnight: false,
      historyProperty: 'TIME',
      historySource: 'input_datetime.radar',
      historySourceSuffix: '',
      url: 'test-url',
      options: {},
    };
    const customLayer = new LayerWithHistory('wms', customConfig, mockMap, mockUrlResolver, mockLinkedEntityService, null);
    customLayer.updateLayer = jest.fn();
    customLayer.render();
    expect(mockLinkedEntityService.onStateChange).toHaveBeenCalledWith('input_datetime.radar', expect.any(Function));
    const cb = mockLinkedEntityService.onStateChange.mock.calls[0][1];
    cb('2023-10-05T12:00:00Z');
    expect(customLayer.updateLayer).toHaveBeenCalledWith(new Date('2023-10-05T12:00:00Z'));
  });

  it('ignores null or invalid dates in updateLayer and unavailable linked entity states', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const layerWithHistory = new LayerWithHistory('wms', mockConfig, mockMap, mockUrlResolver, mockLinkedEntityService, null);
      expect(() => layerWithHistory.updateLayer(null)).not.toThrow();
      expect(() => layerWithHistory.updateLayer(new Date('invalid'))).not.toThrow();
      expect(mockMap.addLayer).not.toHaveBeenCalled();

      layerWithHistory.render();
      const cb = mockLinkedEntityService.onStateChange.mock.calls[0][1];
      expect(() => cb('unavailable')).not.toThrow();
    } finally {
      warnSpy.mockRestore();
    }
  });

  describe('swapping the layer for a new date', () => {
    const render = (config = {}) => {
      const layerWithHistory = new LayerWithHistory('wms', { ...mockConfig, ...config }, mockMap, mockUrlResolver, mockLinkedEntityService, mockDateRangeManager);
      const group = layerWithHistory.render();
      const show = (date) => {
        mockDateRangeManager.onDateRangeChange.mock.calls[0][0]({ start: new Date(date) });
        return group.getLayers().at(-1);
      };
      return { layerWithHistory, group, show };
    };

    it('keeps the previous layer until the new one has loaded, then deregisters it', () => {
      const { layerWithHistory, group, show } = render();
      const oldLayer = show('2023-10-05T14:48:00Z');
      oldLayer.fire('load');
      const newLayer = show('2023-10-06T14:48:00Z');
      expect(mockUrlResolver.registerLayer).toHaveBeenCalledWith(newLayer, mockConfig.url);
      expect(group.getLayers()).toEqual([oldLayer, newLayer]);

      newLayer.fire('load');

      expect(group.getLayers()).toEqual([newLayer]);
      expect(mockMap.hasLayer(oldLayer)).toBe(false);
      expect(mockMap.hasLayer(newLayer)).toBe(true);
      expect(mockUrlResolver.deregisterLayer).toHaveBeenCalledWith(oldLayer);
      expect(layerWithHistory.layer).toBe(newLayer);
    });

    it('drops a layer that is still loading when a newer date comes in', () => {
      const { layerWithHistory, group, show } = render();
      const slowLayer = show('2023-10-05T14:48:00Z');
      const newLayer = show('2023-10-06T14:48:00Z');
      expect(group.getLayers()).toEqual([newLayer]);
      expect(mockUrlResolver.deregisterLayer).toHaveBeenCalledWith(slowLayer);

      newLayer.fire('load');
      slowLayer.fire('load');

      expect(group.getLayers()).toEqual([newLayer]);
      expect(layerWithHistory.layer).toBe(newLayer);
    });

    it('starts hidden with visible: false, and shows the latest date once added', () => {
      const { group, show } = render({ visible: false });
      show('2023-10-05T14:48:00Z');
      const newLayer = show('2023-10-06T14:48:00Z');
      expect(mockMap.hasLayer(group)).toBe(false);
      expect(mockMap.hasLayer(newLayer)).toBe(false);
      expect(group.getLayers()).toEqual([newLayer]);

      mockMap.addLayer(group);
      expect(mockMap.hasLayer(newLayer)).toBe(true);

      mockMap.removeLayer(group);
      expect(mockMap.hasLayer(newLayer)).toBe(false);
    });

    it('gives the layer of a new date the z-index of the previous one', () => {
      const { group, show } = render();
      show('2023-10-05T14:48:00Z').fire('load');
      group.setZIndex(3);
      expect(show('2023-10-06T14:48:00Z').options.zIndex).toBe(3);
    });
  });

  it('warns and returns when historySource is auto without dateRangeManager or historyStart', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      mockConfig.historyStart = null;
      const layerWithHistory = new LayerWithHistory('tile', mockConfig, mockMap, mockUrlResolver, mockLinkedEntityService, null);
      expect(layerWithHistory.render()).toBeUndefined();
      expect(mockMap.addLayer).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('should if a historyStart entity is defined, use the LinkedEntityService', () => {
    mockConfig.historyStart = { entity: 'some_entity' };
    const layerWithHistory = new LayerWithHistory('wms', mockConfig, mockMap, mockUrlResolver, mockLinkedEntityService, null);
    layerWithHistory.render();

    expect(mockLinkedEntityService.onStateChange).toHaveBeenCalledWith('some_entity', expect.any(Function));
  });


  it("should update the layer if there is a new date from the DateRangeManager", () => {
      
    const dateRangeManager = {
      listeners: [],
      onDateRangeChange: (callback) => {
        dateRangeManager.listeners.push(callback);
      },
      triggerDateRangeChange: (newDate) => {
        dateRangeManager.listeners.forEach((callback) => callback(newDate));
      }
    };
    const config = new LayerConfig();
    config.historySource = "auto";
    const layer = new LayerWithHistory("tile", config, mockMap, {}, {}, dateRangeManager);
    layer.updateLayer = jest.fn();
    layer.dateRangeManager = dateRangeManager;
    layer.render();
    dateRangeManager.triggerDateRangeChange("2023-01-01");
    expect(layer.updateLayer).toHaveBeenCalled();

  });

});