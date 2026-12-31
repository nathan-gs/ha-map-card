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

  describe("state_attr() and full Jinja2 template support (#134)", () => {
    it("resolves state_attr() placeholders synchronously in resolveUrl", () => {
      const hass = {
        states: {
          "sensor.radar": {
            state: "ok",
            attributes: { tile_version: "20261219" },
          },
        },
      };
      const service = new HaUrlResolveService(hass, {});
      expect(
        service.resolveUrl("https://radar.example/{{ state_attr('sensor.radar', 'tile_version') }}/{z}/{x}/{y}.png")
      ).toBe("https://radar.example/20261219/{z}/{x}/{y}.png");
    });

    it("resolves state_attr() to the latest rendered value, not to the attribute at setup", () => {
      let callback;
      const hass = {
        states: { "sensor.radar": { state: "ok", attributes: { version: "v1" } } },
        connection: {
          subscribeMessage: jest.fn((cb) => {
            callback = cb;
            return Promise.resolve(() => {});
          }),
        },
      };
      const service = new HaUrlResolveService(hass, {});
      const template = "/styles/{{ state_attr('sensor.radar', 'version') }}.json";
      const reloaded = [];
      service.registerLayer({ setUrl: () => reloaded.push(service.resolveUrl(template)) }, template);
      expect(service.resolveUrl(template)).toBe("/styles/v1.json");

      callback({ result: "/styles/v2.json" });
      expect(reloaded).toEqual(["/styles/v2.json"]);
    });

    it("subscribes via render_template for full Jinja2 and state_attr URLs, updates shared layers, and unsubscribes on deregister/disconnect", async () => {
      let callback;
      const unsubSpy = jest.fn();
      const hass = {
        states: {},
        connection: {
          subscribeMessage: jest.fn((cb) => {
            callback = cb;
            return Promise.resolve(unsubSpy);
          }),
        },
      };
      const linkedEntityService = { onStateChange: jest.fn() };
      const service = new HaUrlResolveService(hass, linkedEntityService);
      const template = "https://tile.example/{% if is_state('input_boolean.hd', 'on') %}hd{% else %}sd{% endif %}/{z}/{x}/{y}.png";
      const layer1 = { setUrl: jest.fn() };
      const layer2 = { setUrl: jest.fn() };

      service.registerLayer(layer1, template);
      service.registerLayer(layer2, template);

      // Shared subscription (only 1 WS subscription for 2 layers using the same template)
      expect(hass.connection.subscribeMessage).toHaveBeenCalledTimes(1);
      expect(linkedEntityService.onStateChange).not.toHaveBeenCalled();
      await Promise.resolve();

      callback({ result: "https://tile.example/hd/{z}/{x}/{y}.png" });
      expect(layer1.setUrl).toHaveBeenCalledWith("https://tile.example/hd/{z}/{x}/{y}.png");
      expect(layer2.setUrl).toHaveBeenCalledWith("https://tile.example/hd/{z}/{x}/{y}.png");
      // Cached rendered value is returned by resolveUrl (used by BaseLayer/VectorLayer reloads)
      expect(service.resolveUrl(template)).toBe("https://tile.example/hd/{z}/{x}/{y}.png");

      // Deregistering one layer keeps the subscription active for the second
      service.deregisterLayer(layer1);
      expect(unsubSpy).not.toHaveBeenCalled();
      callback({ result: "https://tile.example/sd/{z}/{x}/{y}.png" });
      expect(layer1.setUrl).toHaveBeenCalledTimes(1);
      expect(layer2.setUrl).toHaveBeenLastCalledWith("https://tile.example/sd/{z}/{x}/{y}.png");

      // Deregistering the last layer unsubscribes
      service.deregisterLayer(layer2);
      expect(unsubSpy).toHaveBeenCalledTimes(1);

      // disconnect() cleans up active template subscriptions
      const unsubSpy2 = jest.fn();
      hass.connection.subscribeMessage.mockImplementationOnce(() => Promise.resolve(unsubSpy2));
      const layer3 = { setUrl: jest.fn() };
      service.registerLayer(layer3, "https://radar.example/{{ state_attr('sensor.radar', 'v') }}/{z}/{x}/{y}.png");
      await Promise.resolve();
      service.disconnect();
      expect(unsubSpy2).toHaveBeenCalledTimes(1);
      expect(service.templateSubscriptions.size).toBe(0);
    });
  });
});