import TileLayerConfig from "../../configs/TileLayerConfig";
import WmsLayerConfig from "../../configs/WmsLayerConfig";
import Layer from "../../models/Layer";
import LayerWithHistory from "../../models/LayerWithHistory";
import L from "leaflet";


export default class TileLayersService {
  
  /** @type {L.Map} */
  map;
  /** @type {[TileLayerConfig]} */
  tileLayersConfig = [];
  /** @type {[WmsLayerConfig]} */
  wmsLayersConfig = [];
  /** @type {HaUrlResolveService} */
  urlResolver;
  /** @type {LinkedEntityService} */
  linkedEntityService;
  /** @type {DateRangeManager} */
  dateRangeManager;
  /** @type {boolean} */
  layerControl = false;
  /** @type {L.Control.Layers|null} */
  layersControl = null;

  constructor(map, tileLayersConfig, wmsLayersConfig, urlResolver, linkedEntityService, dateRangeManager, layerControl = false) {
    this.map = map;
    this.tileLayersConfig = tileLayersConfig;
    this.wmsLayersConfig = wmsLayersConfig;
    this.urlResolver = urlResolver;
    this.linkedEntityService = linkedEntityService;
    this.dateRangeManager = dateRangeManager;
    this.layerControl = Boolean(layerControl);
  }

  async setup() {
    const overlays = {};
    this._addLayers(this.map, this.tileLayersConfig, 'tile', overlays);
    this._addLayers(this.map, this.wmsLayersConfig, 'wms', overlays);

    if (Object.keys(overlays).length > 0) {
      this.layersControl = L.control.layers(null, overlays).addTo(this.map);
    }
  }

  async render() {}

  /**
   * @param {L.Map} map
   * @param {[LayerConfig]} configs  
   * @param {string} layerType 
   * @param {object} overlays
   */
  _addLayers(map, configs, layerType, overlays) {
    configs.forEach((l, idx) => {
      const layer = l.historyProperty 
      ? new LayerWithHistory(layerType, l, map, this.urlResolver, this.linkedEntityService, this.dateRangeManager)
      : new Layer(layerType, l, map, this.urlResolver);
      const leafletLayer = layer.render();
      if (leafletLayer && (this.layerControl || l.name)) {
        const label = l.name || `${layerType.toUpperCase()} ${idx + 1}`;
        overlays[label] = leafletLayer;
      }
    });
  }
}