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
  /** @type {import("../../services/HaUrlResolveService").default} */
  urlResolver;
  /** @type {import("../../services/HaLinkedEntityService").default} */
  linkedEntityService;
  /** @type {import("../../services/HaDateRangeService").default} */
  dateRangeManager;
  /** @type {boolean} */
  layerControl = false;
  /** @type {boolean} */
  darkMode = false;
  /** @type {boolean} */
  isRtl = false;
  /** @type {L.Control.Layers|null} */
  layersControl = null;
  /** @type {VectorLayer[]} */
  vectorLayers = [];
  /**
   * Layers that asked for a one-tap on-map button, in config order.
   * @type {{label: string, icon: string, iconOff: string|null, layer: L.Layer}[]}
   */
  layerButtons = [];

  /**
   * @param {object} [options]
   * @param {L.Map} [options.map] Leaflet map the layers are added to
   * @param {[TileLayerConfig]} [options.tileLayersConfig]
   * @param {[WmsLayerConfig]} [options.wmsLayersConfig]
   * @param {import("../../services/HaUrlResolveService").default} [options.urlResolver]
   * @param {import("../../services/HaLinkedEntityService").default} [options.linkedEntityService]
   * @param {import("../../services/HaDateRangeService").default} [options.dateRangeManager]
   * @param {boolean} [options.layerControl] Also list unnamed layers in the layer control, under a generated label
   * @param {[VectorLayerConfig]} [options.vectorLayersConfig]
   * @param {boolean} [options.darkMode]
   * @param {object|null} [options.hass] Home Assistant object
   * @param {boolean} [options.isRtl] Put the layer control on the left
   */
  constructor({
    map,
    tileLayersConfig,
    wmsLayersConfig,
    urlResolver,
    linkedEntityService,
    dateRangeManager,
    layerControl = false,
    vectorLayersConfig = [],
    darkMode = false,
    hass = null,
    isRtl = false,
  } = {}) {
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
    this.isRtl = Boolean(isRtl);
  }

  async setup() {
    const overlays = {};
    this._addLayers(this.map, this.tileLayersConfig, 'tile', overlays);
    this._addLayers(this.map, this.wmsLayersConfig, 'wms', overlays);
    this._addVectorLayers(this.map, this.vectorLayersConfig, overlays);

    if (Object.keys(overlays).length > 0) {
      const options = this.isRtl ? { position: 'topleft' } : undefined;
      this.layersControl = (options
        ? L.control.layers(null, overlays, options)
        : L.control.layers(null, overlays)
      ).addTo(this.map);
    }
  }

  /**
   * Reposition the layer control when RTL direction changes at runtime.
   * @param {boolean} isRtl
   */
  setRtl(isRtl) {
    this.isRtl = Boolean(isRtl);
    this.layersControl?.setPosition?.(this.isRtl ? 'topleft' : 'topright');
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
   * @param {L.Layer} layer
   * @returns {boolean} true when the layer is one with an on-map button
   */
  hasLayerButton(layer) {
    return this.layerButtons.some((b) => b.layer === layer);
  }

  /**
   * Show the layer if hidden, hide it if shown. The layer control, if any,
   * follows by itself, as it listens to its layers being added and removed.
   * @param {L.Layer} layer
   */
  toggleLayer(layer) {
    if (this.map.hasLayer(layer)) {
      this.map.removeLayer(layer);
    } else {
      this.map.addLayer(layer);
    }
  }

  /**
   * Clean up vector overlay layers on card teardown.
   */
  cleanup() {
    this.vectorLayers.forEach((layer) => layer.cleanup());
    this.vectorLayers = [];
    this.layerButtons = [];
    this.layersControl?.remove?.();
    this.layersControl = null;
  }

  /**
   * @param {L.Map} map
   * @param {[import("../../configs/LayerConfig").default]} configs
   * @param {string} layerType 
   * @param {object} overlays
   */
  _addLayers(map, configs, layerType, overlays) {
    configs.forEach((l, idx) => {
      const layer = l.historyProperty 
      ? new LayerWithHistory(layerType, l, map, this.urlResolver, this.linkedEntityService, this.dateRangeManager)
      : new Layer(layerType, l, map, this.urlResolver);
      const leafletLayer = layer.render();
      const label = l.name || `${layerType.toUpperCase()} ${idx + 1}`;
      if (leafletLayer && (this.layerControl || l.name)) {
        overlays[label] = leafletLayer;
      }
      if (leafletLayer && l.buttonIcon) {
        this.layerButtons.push({ label, icon: l.buttonIcon, iconOff: l.buttonIconOff ?? null, layer: leafletLayer });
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