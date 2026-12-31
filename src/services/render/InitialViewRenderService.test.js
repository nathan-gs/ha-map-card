import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import L from "leaflet";
import InitialViewRenderService from "./InitialViewRenderService";
import Logger from "../../util/Logger.js";

describe("InitialViewRenderService", () => {
  describe("render", () => {
    it("should have a method", () => {
      expect(new InitialViewRenderService().render).toBeDefined();
    });
  });

  describe("setup", () => {
    it("should have a method", () => {
      expect(new InitialViewRenderService().setup).toBeDefined();
    });

    it("should apply the view immediately when the container is already sized", () => {
      const MockResizeObserver = jest.fn();
      globalThis.ResizeObserver = MockResizeObserver;

      const map = {
        getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
        setView: jest.fn()
      };
      const config = { x: 51, y: 3, zoom: 12 };
      const service = new InitialViewRenderService(map, config, {}, {});

      service.setup();

      expect(map.setView).toHaveBeenCalledWith([51, 3], 12);
      expect(MockResizeObserver).not.toHaveBeenCalled();
    });

    it("should defer the view when the container has no dimensions yet", () => {
      const container = { clientWidth: 0, clientHeight: 0 };
      let observerCallback;
      globalThis.ResizeObserver = jest.fn((cb) => {
        observerCallback = cb;
        return { observe: jest.fn(), disconnect: jest.fn() };
      });

      const map = {
        getContainer: () => container,
        setView: jest.fn(),
        invalidateSize: jest.fn()
      };
      const config = { x: 51, y: 3, zoom: 12 };
      const service = new InitialViewRenderService(map, config, {}, {});

      service.setup();
      expect(map.setView).not.toHaveBeenCalled();

      container.clientWidth = 100;
      container.clientHeight = 100;
      container.isConnected = true;
      observerCallback();

      expect(map.invalidateSize).toHaveBeenCalled();
      expect(map.setView).toHaveBeenCalledWith([51, 3], 12);
    });

    it("uses updated hass from render(hass) when re-focusing on focusEntity", () => {
      const map = {
        getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
        setView: jest.fn(),
      };
      const config = { focusEntity: "person.alice", zoom: 14 };
      const initialHass = {
        states: { "person.alice": { attributes: { latitude: 10, longitude: 20 } } },
      };
      const service = new InitialViewRenderService(map, config, initialHass, { setInitialView: jest.fn() });

      service.setup();
      expect(map.setView).toHaveBeenLastCalledWith([10, 20], 14);

      const updatedHass = {
        states: { "person.alice": { attributes: { latitude: 50, longitude: 60 } } },
      };
      service.render(updatedHass);
      service.setup();
      expect(map.setView).toHaveBeenLastCalledWith([50, 60], 14);
    });

    it("falls back to entitiesRenderService.setInitialView when no x/y or focusEntity is configured", () => {
      const map = {
        getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
        setView: jest.fn(),
      };
      const entitiesRenderService = { setInitialView: jest.fn() };
      const service = new InitialViewRenderService(map, { zoom: 12 }, { states: {} }, entitiesRenderService);

      service.setup();
      expect(entitiesRenderService.setInitialView).toHaveBeenCalledTimes(1);
    });

    describe("on a real map", () => {
      const at = (latitude, longitude) => ({ states: { "person.alice": { attributes: { latitude, longitude } } } });
      const unknown = { states: { "person.alice": { attributes: {} } } };
      let map, points, entitiesRenderService;

      const setup = (config, hass) => {
        const service = new InitialViewRenderService(map, { zoom: 14, ...config }, hass, entitiesRenderService);
        service.setup();
        return service;
      };

      beforeEach(() => {
        const container = document.createElement("div");
        Object.defineProperties(container, { clientWidth: { value: 400 }, clientHeight: { value: 400 } });
        map = L.map(container, { attributionControl: false });
        points = [[1, 2], [3, 4]];
        entitiesRenderService = {
          setInitialView: jest.fn(() => points.length > 0 && map.fitBounds(points, { animate: false })),
        };
        jest.spyOn(Logger, "warn").mockImplementation(() => {});
      });

      afterEach(() => {
        jest.restoreAllMocks();
      });

      it("fits the entities, and goes to focusEntity once it has a position", () => {
        const service = setup({ focusEntity: "person.alice" }, unknown);
        const warnings = () => map.getContainer().querySelector(".leaflet-control-attribution")?.textContent ?? "";
        expect(map.getCenter().lat).toBeCloseTo(2, 1);
        expect(warnings()).toContain("Focus entity: person.alice has no location");

        // Nothing new: leave the map where it is, the user may have moved it
        service.render(unknown);
        expect(entitiesRenderService.setInitialView).toHaveBeenCalledTimes(1);
        expect(Logger.warn).toHaveBeenCalledTimes(1);

        service.render(at(50, 60));
        expect(map.getCenter()).toMatchObject({ lat: 50, lng: 60 });
        expect(map.getZoom()).toBe(14);
        expect(warnings()).toBe("");

        // From here on it is the initial view, not a follow
        service.render(at(51, 61));
        expect(map.getCenter()).toMatchObject({ lat: 50, lng: 60 });
      });

      it("shows x/y until focusEntity has a position", () => {
        const service = setup({ focusEntity: "person.alice", x: 10, y: 20 }, unknown);
        expect(map.getCenter()).toMatchObject({ lat: 10, lng: 20 });
        expect(entitiesRenderService.setInitialView).not.toHaveBeenCalled();

        service.render(at(50, 60));
        expect(map.getCenter()).toMatchObject({ lat: 50, lng: 60 });
      });

      it("goes to focusEntity rather than to x/y", () => {
        setup({ focusEntity: "person.alice", x: 10, y: 20 }, at(50, 60));
        expect(map.getCenter()).toMatchObject({ lat: 50, lng: 60 });
      });

      it("fits the entities once there are any", () => {
        points = [];
        const service = setup({}, unknown);
        service.render(unknown);
        expect(map.getZoom()).toBeUndefined();

        points = [[1, 2], [3, 4]];
        service.render(unknown);
        expect(map.getCenter().lat).toBeCloseTo(2, 1);

        entitiesRenderService.setInitialView.mockClear();
        service.render(unknown);
        expect(entitiesRenderService.setInitialView).not.toHaveBeenCalled();
      });
    });

    it("throws descriptive errors when focusEntity is missing or has no coordinates", () => {
      const service = new InitialViewRenderService({}, {}, {}, {});
      expect(() => service.getFocusedEntityLatLng("person.missing", { states: {} }))
        .toThrow("Entity person.missing not found");
      expect(() => service.getFocusedEntityLatLng("person.noloc", { states: { "person.noloc": { attributes: {} } } }))
        .toThrow("Entity person.noloc has no longitude & latitude.");
    });

    it("disconnects pending ResizeObserver on cleanup()", () => {
      const disconnect = jest.fn();
      globalThis.ResizeObserver = jest.fn(() => ({ observe: jest.fn(), disconnect }));
      const map = {
        getContainer: () => ({ clientWidth: 0, clientHeight: 0 }),
        setView: jest.fn(),
      };
      const service = new InitialViewRenderService(map, { x: 1, y: 2, zoom: 10 }, {}, {});
      service.setup();
      service.cleanup();
      expect(disconnect).toHaveBeenCalledTimes(1);
    });

    it("guards map.setView with entitiesRenderService.runAutoFit when focus_entity is set (#273)", () => {
      const callOrder = [];
      const map = {
        getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
        setView: jest.fn(() => callOrder.push("setView")),
      };
      const entitiesRenderService = {
        runAutoFit: jest.fn((fn) => {
          callOrder.push("runAutoFit:start");
          fn();
          callOrder.push("runAutoFit:end");
        }),
      };
      const config = { focusEntity: "person.alice", zoom: 13 };
      const hass = {
        states: { "person.alice": { attributes: { latitude: 51, longitude: 3 } } },
      };
      const service = new InitialViewRenderService(map, config, hass, entitiesRenderService);

      service.setup();

      expect(entitiesRenderService.runAutoFit).toHaveBeenCalledTimes(1);
      expect(map.setView).toHaveBeenCalledWith([51, 3], 13);
      expect(callOrder).toEqual(["runAutoFit:start", "setView", "runAutoFit:end"]);
    });
  });
});