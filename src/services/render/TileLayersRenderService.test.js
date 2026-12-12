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

    it("adds a Leaflet layer control when layers have names and respects visible: false (#115)", async () => {
      const addTo = jest.fn();
      const control = { addTo };
      addTo.mockReturnValue(control);
      jest.spyOn(L.control, "layers").mockReturnValue(control);

      const map = { addLayer: jest.fn() };
      const urlResolver = { resolveUrl: (u) => u, registerLayer: jest.fn() };
      const tileCfg = new TileLayerConfig("https://rain.example/{z}/{x}/{y}.png", {}, null, null, "Rain", true);
      const wmsCfg = new WmsLayerConfig("https://clouds.example/wms", {}, null, null, "Clouds", false);

      const service = new TileLayersRenderService(map, [tileCfg], [wmsCfg], urlResolver, {}, {}, false);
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

      const service = new TileLayersRenderService(map, [tileCfg], [], urlResolver, {}, {}, false);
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

      const service = new TileLayersRenderService(
        map,
        [tileCfg],
        [wmsCfg],
        urlResolver,
        {},
        {},
        false,
        [vecVisible, vecHidden],
        false
      );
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

      const service = new TileLayersRenderService(
        map,
        [tileCfg],
        [wmsCfg],
        urlResolver,
        {},
        {},
        true,
        [vecCfg],
        false,
        hass
      );
      await service.setup();

      const [, overlays] = L.control.layers.mock.calls[0];
      expect(Object.keys(overlays)).toEqual(["TILE 1", "WMS 1", "VECTOR 1"]);
      expect(service.vectorLayers[0]._hass).toBe(hass);
    });
  });
});