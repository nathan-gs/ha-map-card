import TileLayerConfig from "../../configs/TileLayerConfig";
import WmsLayerConfig from "../../configs/WmsLayerConfig";
import VectorLayerConfig from "../../configs/VectorLayerConfig";
import Layer from "../../models/Layer";
import LayerWithHistory from "../../models/LayerWithHistory";
import VectorLayer from "../../leaflet/VectorLayer";
import L from "leaflet";


export default class TileLayersService {
  
  /** @type {L.Map} */
  map;
  /** @type {[TileLayerConfig]} */
  tileLayersConfig = [];
  /** @type {[WmsLayerConfig]} */
  wmsLayersConfig = [];
  /** @type {[VectorLayerConfig]} */
  vectorLayersConfig = [];
  /** @type {HaUrlResolveService} */
  urlResolver;
  /** @type {LinkedEntityService} */
  linkedEntityService;
  /** @type {DateRangeManager} */
  dateRangeManager;
  /** @type {boolean} */
  layerControl = false;
  /** @type {boolean} */
  darkMode = false;
  /** @type {L.Control.Layers|null} */
  layersControl = null;
  /** @type {VectorLayer[]} */
  vectorLayers = [];

  constructor(map, tileLayersConfig, wmsLayersConfig, urlResolver, linkedEntityService, dateRangeManager, layerControl = false, vectorLayersConfig = [], darkMode = false, hass = null) {
    this.map = map;
    this.tileLayersConfig = tileLayersConfig;
    this.wmsLayersConfig = wmsLayersConfig;
    this.vectorLayersConfig = vectorLayersConfig ?? [];
    this.urlResolver = urlResolver;
    this.linkedEntityService = linkedEntityService;
    this.dateRangeManager = dateRangeManager;
    this.layerControl = Boolean(layerControl);
    this.darkMode = Boolean(darkMode);
    this.hass = hass;
  }

  async setup() {
    const overlays = {};
    this._addLayers(this.map, this.tileLayersConfig, 'tile', overlays);
    this._addLayers(this.map, this.wmsLayersConfig, 'wms', overlays);
    this._addVectorLayers(this.map, this.vectorLayersConfig, overlays);

    if (Object.keys(overlays).length > 0) {
      this.layersControl = L.control.layers(null, overlays).addTo(this.map);
    }
  }

  async render() {}

  /**
   * Propagate dark mode changes to any vector overlay layers.
   * @param {boolean} darkMode
   */
  setDarkMode(darkMode) {
    this.darkMode = Boolean(darkMode);
    this.vectorLayers.forEach((layer) => layer.setDarkMode(this.darkMode));
  }

  /**
   * Clean up vector overlay layers on card teardown.
   */
  cleanup() {
    this.vectorLayers.forEach((layer) => layer.cleanup());
    this.vectorLayers = [];
  }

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

  /**
   * @param {L.Map} map
   * @param {[VectorLayerConfig]} configs
   * @param {object} overlays
   */
  _addVectorLayers(map, configs, overlays) {
    configs.forEach((cfg, idx) => {
      const vectorLayer = new VectorLayer(cfg, {
        urlResolver: this.urlResolver,
        hass: this.hass,
        darkMode: this.darkMode,
      });
      this.vectorLayers.push(vectorLayer);
      if (cfg.visible !== false) {
        vectorLayer.addTo(map);
      }
      if (this.layerControl || cfg.name) {
        const label = cfg.name || `VECTOR ${idx + 1}`;
        overlays[label] = vectorLayer;
      }
    });
  }
}