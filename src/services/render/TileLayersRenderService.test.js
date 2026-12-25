import TileLayersRenderService from "./TileLayersRenderService";
import TileLayerConfig from "../../configs/TileLayerConfig";
import WmsLayerConfig from "../../configs/WmsLayerConfig";
import VectorLayerConfig from "../../configs/VectorLayerConfig";
import L from "leaflet";
import { describe, expect, it, jest, afterEach } from "@jest/globals";

describe("TileLayersRenderService", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("render", () => {
    it("should have a method", () => {
      expect(new TileLayersRenderService().render).toBeDefined();
    });
  });

  describe("setup", () => {
    it("should have a method", () => {
      expect(new TileLayersRenderService().setup).toBeDefined();
    });

    it("collects layers with a button, named or not, hidden or shown", async () => {
      jest.spyOn(L.control, "layers").mockReturnValue({ addTo: jest.fn() });
      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const satellite = new TileLayerConfig("https://sat.example/{z}/{y}/{x}", {}, null, null, "Satellite", false, "mdi:satellite-variant");
      const plain = new TileLayerConfig("https://plain.example/{z}/{x}/{y}.png", {}, null, null, "Plain", true);
      const clouds = new WmsLayerConfig("https://clouds.example/wms", {}, null, null, null, true, true);

      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [satellite, plain],
        wmsLayersConfig: [clouds],
        urlResolver,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: false,
      });
      await service.setup();

      expect(service.layerButtons.map((b) => [b.label, b.icon])).toEqual([
        ["Satellite", "mdi:satellite-variant"],
        ["WMS 1", "mdi:layers"],
      ]);
      expect(service.hasLayerButton(service.layerButtons[0].layer)).toBe(true);
      expect(service.hasLayerButton({})).toBe(false);
    });

    it("toggleLayer shows a hidden layer and hides a shown one", () => {
      const layer = {};
      const shown = new Set();
      const map = {
        hasLayer: (l) => shown.has(l),
        addLayer: jest.fn((l) => shown.add(l)),
        removeLayer: jest.fn((l) => shown.delete(l)),
      };
      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [],
        wmsLayersConfig: [],
        urlResolver: null,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: false,
      });

      service.toggleLayer(layer);
      expect(map.addLayer).toHaveBeenCalledWith(layer);
      expect(shown.has(layer)).toBe(true);

      service.toggleLayer(layer);
      expect(map.removeLayer).toHaveBeenCalledWith(layer);
      expect(shown.has(layer)).toBe(false);
    });

    it("adds a Leaflet layer control when layers have names and respects visible: false (#115)", async () => {
      const addTo = jest.fn();
      const control = { addTo };
      addTo.mockReturnValue(control);
      jest.spyOn(L.control, "layers").mockReturnValue(control);

      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const tileCfg = new TileLayerConfig("https://rain.example/{z}/{x}/{y}.png", {}, null, null, "Rain", true);
      const wmsCfg = new WmsLayerConfig("https://clouds.example/wms", {}, null, null, "Clouds", false);

      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [tileCfg],
        wmsLayersConfig: [wmsCfg],
        urlResolver,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: false,
      });
      await service.setup();

      expect(map.addLayer).toHaveBeenCalledTimes(1); // Rain added, Clouds hidden initially
      expect(L.control.layers).toHaveBeenCalledTimes(1);
      const [baseLayers, overlays] = L.control.layers.mock.calls[0];
      expect(baseLayers).toBeNull();
      expect(Object.keys(overlays)).toEqual(["Rain", "Clouds"]);
      expect(addTo).toHaveBeenCalledWith(map);
    });

    it("does not add a layer control when layer_control is false and no layer has a name", async () => {
      const layersSpy = jest.spyOn(L.control, "layers");
      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const tileCfg = new TileLayerConfig("https://rain.example/{z}/{x}/{y}.png", {});

      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [tileCfg],
        wmsLayersConfig: [],
        urlResolver,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: false,
      });
      await service.setup();

      expect(layersSpy).not.toHaveBeenCalled();
    });

    it("combines tile_layers, wms, and vector_layers in the layer control and propagates dark mode / cleanup", async () => {
      jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
      const addTo = jest.fn();
      const control = { addTo };
      addTo.mockReturnValue(control);
      jest.spyOn(L.control, "layers").mockReturnValue(control);

      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const tileCfg = new TileLayerConfig("https://rain.example/{z}/{x}/{y}.png", {}, null, null, "Rain", true);
      const wmsCfg = new WmsLayerConfig("https://clouds.example/wms", {}, null, null, "Clouds", false);
      const vecVisible = new VectorLayerConfig({ style: "https://styles.example.com/transit.json", name: "Transit", visible: true });
      const vecHidden = new VectorLayerConfig({ style: "ha", name: "HA Vector", visible: false });

      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [tileCfg],
        wmsLayersConfig: [wmsCfg],
        urlResolver,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: false,
        vectorLayersConfig: [vecVisible, vecHidden],
        darkMode: false,
      });
      await service.setup();

      // Rain + Transit added immediately; Clouds + HA Vector hidden initially
      expect(map.addLayer).toHaveBeenCalledTimes(2);
      const [baseLayers, overlays] = L.control.layers.mock.calls[0];
      expect(baseLayers).toBeNull();
      expect(Object.keys(overlays)).toEqual(["Rain", "Clouds", "Transit", "HA Vector"]);

      const darkSpy = jest.spyOn(service.vectorLayers[1], "setDarkMode");
      service.setDarkMode(true);
      expect(darkSpy).toHaveBeenCalledWith(true);

      const cleanupSpy = jest.spyOn(service.vectorLayers[0], "cleanup");
      service.cleanup();
      expect(cleanupSpy).toHaveBeenCalledTimes(1);
      expect(service.vectorLayers).toHaveLength(0);
    });

    it("generates default labels for unnamed tile, wms, and vector layers when layer_control is true", async () => {
      jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
      const addTo = jest.fn();
      const control = { addTo };
      addTo.mockReturnValue(control);
      jest.spyOn(L.control, "layers").mockReturnValue(control);

      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const hass = { connection: {} };
      const tileCfg = new TileLayerConfig("https://rain.example/{z}/{x}/{y}.png", {});
      const wmsCfg = new WmsLayerConfig("https://clouds.example/wms", {});
      const vecCfg = new VectorLayerConfig("ha");

      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [tileCfg],
        wmsLayersConfig: [wmsCfg],
        urlResolver,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: true,
        vectorLayersConfig: [vecCfg],
        darkMode: false,
        hass,
      });
      await service.setup();

      const [, overlays] = L.control.layers.mock.calls[0];
      expect(Object.keys(overlays)).toEqual(["TILE 1", "WMS 1", "VECTOR 1"]);
      expect(service.vectorLayers[0]._hass).toBe(hass);
    });

    it("positions layer control at topleft in RTL mode and updates on setRtl()", async () => {
      const setPosition = jest.fn();
      const addTo = jest.fn();
      const control = { addTo, setPosition };
      addTo.mockReturnValue(control);
      jest.spyOn(L.control, "layers").mockReturnValue(control);

      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const tileCfg = new TileLayerConfig("https://rain.example/{z}/{x}/{y}.png", {}, null, null, "Rain");

      const service = new TileLayersRenderService({
        map,
        tileLayersConfig: [tileCfg],
        wmsLayersConfig: [],
        urlResolver,
        linkedEntityService: {},
        dateRangeManager: {},
        layerControl: false,
        vectorLayersConfig: [],
        darkMode: false,
        hass: null,
        isRtl: true,
      });
      await service.setup();

      expect(L.control.layers).toHaveBeenCalledWith(null, expect.any(Object), { position: "topleft" });

      service.setRtl(false);
      expect(setPosition).toHaveBeenLastCalledWith("topright");
      service.setRtl(true);
      expect(setPosition).toHaveBeenLastCalledWith("topleft");
    });
  });
});