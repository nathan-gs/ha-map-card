import CircleConfig from '../configs/CircleConfig';
import Logger from '../util/Logger';
import Circle from './Circle'; 
import { describe, beforeEach, it, expect, jest } from '@jest/globals';

describe('Circle', () => {
  let circleConfig;
  let entity;
  let circle;

  beforeEach(() => {
    
    circleConfig = new CircleConfig({
      source: "auto",
      radius: 100,
      color: "#000000",
      fillOpacity: 0.5,
      enabled: true,
      attribute: undefined,
    }, "#000000");
    

    // Mocking Entity
    
    entity = {
      id: 'test-entity',
      latLng: [0, 0],

      attributes: {
        gps_accuracy: 50,
        radius: 200,
      },
      config: {
        id: 'test-entity',
      },
      map: {},
    };
    

    // Mocking Logger
    Logger.debug = jest.fn();
    Logger.error = jest.fn();
    Logger.isDebugEnabled = jest.fn().mockReturnValue(true);

    
    circle = new Circle(circleConfig, entity);
  });

  describe('radius getter', () => {
    it('should return radius from config when source is config', () => {
      circle.config.source = "config";
      expect(circle.radius).toBe(100);
    });

    it('should return attribute value when source is attribute', () => {
      circle.config.source = "attribute";
      circle.config.attribute = "gps_accuracy";
      expect(circle.radius).toBe(50);
    });

    it('should return gps_accuracy when source is auto and gps_accuracy exists', () => {
      circle.config.source = "auto";
      expect(circle.radius).toBe(50);
    });

    it('should return radius from attributes when source is auto and no gps_accuracy', () => {
      entity.attributes = { radius: 200 };
      circle.config.source = "attribute";
      circle.config.attribute = "radius";
      expect(circle.radius).toBe(200);
    });

    it('should return config radius if no other source applies', () => {
      entity.attributes = {};
      expect(circle.radius).toBe(100);
    });

    it('should return 0 if nothing else applies', () => {
      entity.attributes = {};
      circle.config.radius = 0;
      expect(circle.radius).toBe(0);
    });
  });


  describe('update method', () => {
    it('waits for a position before creating the circle and recovers on update', () => {
      entity.latLng = null;
      circle.setup();
      expect(circle.circle).toBeUndefined();
      circle.update();
      expect(circle.circle).toBeUndefined();

      entity.latLng = [34, -92];
      circle.update();
      expect(circle.circle.getLatLng()).toMatchObject({ lat: 34, lng: -92 });
    });

    it('does not replace the last valid circle position with null', () => {
      circle.setup();
      entity.latLng = null;
      circle.update();
      expect(circle.circle.getLatLng()).toMatchObject({ lat: 0, lng: 0 });
    });

    it('does not create a circle when disabled even after a position arrives', () => {
      circle.config.enabled = false;
      entity.latLng = null;
      circle.setup();
      entity.latLng = [34, -92];
      circle.update();
      expect(circle.circle).toBeUndefined();
    });

    it('should update the circle\'s position and radius if it exists', () => {
      circle.entity.attributes = { radius: 0 };
      circle.config.source = "attribute";
      circle.config.attribute = "radius";
      circle.setup(); // Ensure circle exists      
      circle.entity.attributes = { radius: 50 };
      circle.update();
      expect(circle.circle.getRadius()).toBe(50);
    });

    it('skips setLatLng and setRadius redraws when position and radius are unchanged', () => {
      circle.setup();
      const setLatLngSpy = jest.spyOn(circle.circle, 'setLatLng');
      const setRadiusSpy = jest.spyOn(circle.circle, 'setRadius');

      // Unchanged position and radius -> no redraw calls
      circle.update();
      expect(setLatLngSpy).not.toHaveBeenCalled();
      expect(setRadiusSpy).not.toHaveBeenCalled();

      // Only position changes -> only setLatLng called
      entity.latLng = [10, 20];
      circle.update();
      expect(setLatLngSpy).toHaveBeenCalledTimes(1);
      expect(setRadiusSpy).not.toHaveBeenCalled();

      // Only radius changes -> only setRadius called
      circle.config.source = 'attribute';
      circle.config.attribute = 'gps_accuracy';
      entity.attributes = { gps_accuracy: 99 };
      circle.update();
      expect(setLatLngSpy).toHaveBeenCalledTimes(1);
      expect(setRadiusSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('radiusLog', () => {
    it('logs only the matching radius source when debug is enabled', () => {
      circle.config.source = "config";
      Logger.debug.mockClear();
      circle.radiusLog();
      expect(Logger.debug).toHaveBeenCalledTimes(1);
      expect(Logger.debug).toHaveBeenCalledWith(expect.stringContaining("using config"));

      circle.config.source = "auto";
      entity.attributes = { gps_accuracy: 25, radius: 100 };
      Logger.debug.mockClear();
      circle.radiusLog();
      expect(Logger.debug).toHaveBeenCalledTimes(1);
      expect(Logger.debug).toHaveBeenCalledWith(expect.stringContaining("gps_accuracy"));

      entity.attributes = {};
      circle.config.radius = 0;
      Logger.debug.mockClear();
      circle.radiusLog();
      expect(Logger.debug).toHaveBeenCalledTimes(1);
      expect(Logger.debug).toHaveBeenCalledWith(expect.stringContaining("falling back to 0"));
    });
  });
});