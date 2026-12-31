import Logger from "../util/Logger.js";
import HaMapUtilities from "../util/HaMapUtilities.js";
import Layer from "./Layer.js";
import HaLinkedEntityService from "../services/HaLinkedEntityService.js";
import HaDateRangeService from "../services/HaDateRangeService.js";
import Map, { LayerGroup } from 'leaflet';
import TileLayer from "../leaflet/TileLayer.js";
import WMS from "../leaflet/WMS.js";
import HaUrlResolveService from "../services/HaUrlResolveService.js";

/**
 * Holds the layer for the current date. The layer itself is replaced with every
 * new date; this group stays the same, so the layer control and the layer
 * button have something to show and hide.
 */
class DatedLayerGroup extends LayerGroup {
  // The layer control gives every layer a z-index, to keep their order.
  setZIndex(zIndex) {
    this.zIndex = zIndex;
    return super.setZIndex(zIndex);
  }

  addLayer(layer) {
    if (this.zIndex !== undefined) {
      layer.setZIndex(this.zIndex);
    }
    return super.addLayer(layer);
  }
}

export default class LayerWithHistory extends Layer {

  /** @type {HaLinkedEntityService} */
  linkedEntityService;
  /** @type {HaDateRangeService} */
  dateRangeManager;
  /** @type {TileLayer|WMS|null} the layer that is shown */
  layer = null;
  /** @type {TileLayer|WMS|null} the layer for a newer date, that takes its place once loaded */
  loadingLayer = null;
  /** @type {DatedLayerGroup} */
  group = new DatedLayerGroup();

  /**
   * 
   * @param {string} layerType 
   * @param {object} config 
   * @param {Map} map 
   * @param {HaUrlResolveService} urlResolver 
   * @param {HaLinkedEntityService} linkedEntityService 
   * @param {HaDateRangeService} dateRangeManager 
   */
  constructor(layerType, config, map, urlResolver, linkedEntityService, dateRangeManager) {
    super(layerType, config, map, urlResolver);
    this.linkedEntityService = linkedEntityService;
    this.dateRangeManager = dateRangeManager;
  }

  updateLayer(date) {
    if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
      Logger.warn(`[LayerWithHistory]: Invalid date for layer ${this.config.url}: ${date}`);
      return;
    }

    // Force date to midnight. Some WMS services ignore requests for any other times.
    // Useful when using "days ago" etc, given that can be a specific time.
    // Clone first so shared Date instances (e.g. from HaDateRangeService) are not mutated.
    if (this.config.historyForceMidnight) {
      date = new Date(date.getTime());
      date.setUTCHours(0,0,0,0);
    }

    // Set date into `historyProperty` in WMS options
    this.options[this.config.historyProperty] = date.toISOString();

    // Draw our new layer
    const newLayer = this.isWms ? 
      new WMS(this.url, this.options) :
      new TileLayer(this.url, this.options);
    this.urlResolver.registerLayer(newLayer, this.config.url);

    // Drop a layer that is still loading for an earlier date. If it finished
    // after this one, it would take its place.
    this._removeLayer(this.loadingLayer);
    this.loadingLayer = newLayer;

    if (this.map.hasLayer(this.group)) {
      // When its ready, remove the old one.
      newLayer.once('load', () => {
        if (this.loadingLayer === newLayer) {
          this._showLoadingLayer();
        }
      });
    } else {
      // Nothing loads while the group is hidden.
      this._showLoadingLayer();
    }
    this.group.addLayer(newLayer);

    Logger.debug(`[LayerWithHistory]: Layer refreshed with ${this.config.historyProperty}=${date}`);
  }
  
  /** @private */
  _showLoadingLayer() {
    this._removeLayer(this.layer);
    this.layer = this.loadingLayer;
    this.loadingLayer = null;
  }

  /**
   * @private
   * @param {TileLayer|WMS|null} layer
   */
  _removeLayer(layer) {
    if (!layer) {
      return;
    }
    this.group.removeLayer(layer);
    this.urlResolver.deregisterLayer(layer);
    Logger.debug(`[LayerWithHistory]: Layer ${this.config.url} removed`);
  }

  /** @returns {DatedLayerGroup|undefined} what shows and hides this layer, if there is a date to follow */
  render() {
    if (this.config.historySource == 'auto' && !this.dateRangeManager && !this.config.historyStart) {
      Logger.warn(`[LayerWithHistory]: no date range manager: ${this.dateRangeManager} or history start ${this.config.historyStart} set for layer ${this.config.url}`);
      return undefined;
    }
    if (this.config.visible !== false) {
      this.group.addTo(this.map);
    }
    this._followDate();
    return this.group;
  }

  /** @private */
  _followDate() {
    // If source is auto
    if (this.config.historySource == 'auto') {
      // if we have a manager - use it
      if (this.dateRangeManager) {
        Logger.debug(`[LayerWithHistory]: WMS Layer linked to date range.`);
        this.dateRangeManager.onDateRangeChange((range) => {
          this.updateLayer(range.start);
        });

        return;
      }

      // if we have a historyStart
      if (this.config.historyStart) {
        const historyStart = this.config.historyStart;

        // If start is an entity, setup entity config
        if (HaMapUtilities.isHistoryEntityConfig(historyStart)) {
          const entity = historyStart['entity'] ?? historyStart;
          Logger.debug(`[LayerWithHistory]: WMS Layer linked entity history_start: ${entity}`);

          // Link history
          this.linkedEntityService.onStateChange(
            entity,
            (newState) => {
              try {
                const date = HaMapUtilities.getEntityHistoryDate(newState, historyStart['suffix']);
                this.updateLayer(date);
              } catch (e) {
                Logger.warn(`[LayerWithHistory]: Invalid history_start state "${newState}" from ${entity}`, e);
              }
            }
          );  
        } else {
           // Fixed date?
           Logger.debug(`[LayerWithHistory]: WMS Layer set with fixed history_start ${historyStart}`);
           this.updateLayer(HaMapUtilities.convertToAbsoluteDate(historyStart));
        }
      }
      return;
    }

    // History source is set & not auto
    if (this.config.historySource) {
      // if historySource is its own entity. Listen to that instead.
      Logger.debug(`[LayerWithHistory]: WMS Layer set to track custom date entity ${this.config.historySource}`);
      this.linkedEntityService.onStateChange(
        this.config.historySource, // Must provide a date.
        (newState) => {
          try {
            const date = HaMapUtilities.getEntityHistoryDate(newState, this.config.historySourceSuffix);
            this.updateLayer(date);
          } catch (e) {
            Logger.warn(`[LayerWithHistory]: Invalid history source state "${newState}" from ${this.config.historySource}`, e);
          }
        }
      );
    }
  }

}
