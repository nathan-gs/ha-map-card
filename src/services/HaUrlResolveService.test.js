import HaUrlResolveService from "./HaUrlResolveService.js";
import {describe, expect, it, jest} from "@jest/globals";

describe("HaUrlResolveService", () => {
 
  describe("resolveUrl", () => {
    it("should resolve URLs with states", () => {
      const hass = {
        states: {
          "sensor.mySensor": { state: "on" },
        },
      };
      const haUrlResolveService = new HaUrlResolveService(hass);
      const url = "http://localhost:8123/{{ states('sensor.mySensor') }}/test";
      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/on/test");
    });

    it("should resolve URLs without states", () => {
      const hass = {
        states: {
          "sensor.mySensor": { state: "off" },
        },
      };
      const haUrlResolveService = new HaUrlResolveService(hass);
      const url = "http://localhost:8123/bla/test";
      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/bla/test");
    });

    it("should resolve URLs with multiple states", () => {
      const hass = {
        states: {
          "sensor.mySensor": { state: "on" },
          "sensor.myOtherSensor": { state: "wordmap" },
        },
      };
      const haUrlResolveService = new HaUrlResolveService(hass);
      const url = "http://localhost:8123/{{ states('sensor.mySensor') }}/test/{{ states('sensor.myOtherSensor') }}";
      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/on/test/wordmap");
    });
    
    it("should resolve URLs with missing states", () => {
      const hass = {
        states: {
          "sensor.mySensor": { state: "on" },
        },
      };

      jest.spyOn(console, 'warn').mockImplementation();

      const haUrlResolveService = new HaUrlResolveService(hass);
      const url = "http://localhost:8123/{{ states('sensor.mySensor') }}/test/{{ states('sensor.myOtherSensor') }}/bla";
      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/on/test//bla");
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('[HaUrlResolveService]: sensor.myOtherSensor not found'),
      )
    });

    it("should resolve URLs coming from linkedentityservice", () => {
      const hass = {
        states: {
          "sensor.mySensor": { state: "on" },
        },
      };      
      const haUrlResolveService = new HaUrlResolveService(hass, {});
      const url = "http://localhost:8123/{{ states('sensor.mySensor') }}/test";
      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/on/test");

      haUrlResolveService.states = {
        "sensor.mySensor": "off"
      };

      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/off/test");
    });

    it("should resolve numeric 0 from linkedEntityService instead of falling back to hass.states", () => {
      const hass = {
        states: {
          "sensor.offset": { state: "5" },
        },
      };
      const haUrlResolveService = new HaUrlResolveService(hass, {});
      haUrlResolveService.states = { "sensor.offset": 0 };
      const url = "http://localhost:8123/{{ states('sensor.offset') }}/tiles";
      expect(haUrlResolveService.resolveUrl(url)).toBe("http://localhost:8123/0/tiles");
    });
  });

  describe("resolveEntities", () => {
    it("should resolve URLs with states", () => {
      const haUrlResolveService = new HaUrlResolveService({});
      const url = "http://localhost:8123/{{ states('sensor.mySensor') }}/test";
      expect(haUrlResolveService.resolveEntities(url)).toEqual(["sensor.mySensor"]);
    });

    it("should resolve URLs with multiple states", () => {
      
      const haUrlResolveService = new HaUrlResolveService({});
      const url = "http://localhost:8123/{{ states('sensor.mySensor') }}/test/{{ states('sensor.myOtherSensor') }}";
      expect(haUrlResolveService.resolveEntities(url)).toEqual(["sensor.mySensor", "sensor.myOtherSensor"]);
    });
  });

  describe("onUpdate of state", () => {
    it("should call the setUrl method", () => {

      const linkedEntityService = {
        onStateChange: jest.fn(),
      };
      const haUrlResolveService = new HaUrlResolveService({}, linkedEntityService);
      const layer = { setUrl: jest.fn() };

      haUrlResolveService.registerLayer(layer, "http://localhost:8123/{{ states('sensor.mySensor') }}/test");

      expect(haUrlResolveService.entityLayers["sensor.mySensor"].layers.size).toBe(1);
      
      expect(linkedEntityService.onStateChange).toHaveBeenCalled();

      
    });

    it("only keep layers with extractable entities", () => {
      const hass = {};
      const linkedEntityService = {
        onStateChange: jest.fn(),
      };
      const haUrlResolveService = new HaUrlResolveService(hass, linkedEntityService);
      const layer = {};
      haUrlResolveService.registerLayer(layer, "http://localhost:8123/bla/test");
      expect(haUrlResolveService.entityLayers).toEqual({});
      haUrlResolveService.deregisterLayer(layer);
      expect(haUrlResolveService.entityLayers).toEqual({});


    });

    it("should add layers to the entityLayers", () => {
      const linkedEntityService = {
        onStateChange: jest.fn(),
      };
      const haUrlResolveService = new HaUrlResolveService({}, linkedEntityService);
      const layer1 = {};

      haUrlResolveService.registerLayer(layer1, "http://localhost:8123/{{ states('sensor.mySensor') }}/test");
      expect(haUrlResolveService.entityLayers["sensor.mySensor"].layers.size).toBe(1);
      expect(Object.keys(haUrlResolveService.entityLayers).length).toBe(1);

      const layer2 = {};
      haUrlResolveService.registerLayer(layer2, "http://localhost:8123/{{ states('sensor.mySensor') }}/test");
      expect(haUrlResolveService.entityLayers["sensor.mySensor"].layers.size).toBe(2);
      expect(Object.keys(haUrlResolveService.entityLayers).length).toBe(1);

      const layer3 = {};
      haUrlResolveService.registerLayer(layer3, "http://localhost:8123/{{ states('sensor.myOtherSensor') }}/test");
      expect(haUrlResolveService.entityLayers["sensor.myOtherSensor"].layers.size).toBe(1);
      expect(Object.keys(haUrlResolveService.entityLayers).length).toBe(2);
    });

    it("should deregister a registered layer without throwing and keep other layers", () => {
      let stateCb;
      const linkedEntityService = {
        onStateChange: jest.fn((entity, cb) => { stateCb = cb; }),
      };
      const haUrlResolveService = new HaUrlResolveService({ states: {} }, linkedEntityService);
      const layer1 = { setUrl: jest.fn() };
      const layer2 = { setUrl: jest.fn() };

      haUrlResolveService.registerLayer(layer1, "http://localhost:8123/{{ states('sensor.mySensor') }}/a");
      haUrlResolveService.registerLayer(layer2, "http://localhost:8123/{{ states('sensor.mySensor') }}/b");

      haUrlResolveService.deregisterLayer(layer1);
      expect(haUrlResolveService.entityLayers["sensor.mySensor"].layers.size).toBe(1);

      stateCb("v2");
      expect(layer1.setUrl).not.toHaveBeenCalled();
      expect(layer2.setUrl).toHaveBeenCalledWith("http://localhost:8123/v2/b");
    });
  });
});