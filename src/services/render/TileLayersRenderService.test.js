import TileLayersRenderService from "./TileLayersRenderService";
import TileLayerConfig from "../../configs/TileLayerConfig";
import WmsLayerConfig from "../../configs/WmsLayerConfig";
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
  });
});