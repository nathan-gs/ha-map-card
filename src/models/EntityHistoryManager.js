import { LayerGroup } from 'leaflet';
import EntityHistory from './EntityHistory';
import HaMapUtilities from '../util/HaMapUtilities';
import HaHistoryService from '../services/HaHistoryService';
import HaDateRangeService from '../services/HaDateRangeService';
import HaLinkedEntityService from '../services/HaLinkedEntityService';
import Logger from '../util/Logger';
import TimelineEntry from './TimelineEntry';
/** @typedef {import('./Entity').default} Entity */

export default class EntityHistoryManager {
  /** @type {Entity} */
  entity;
  /** @type {LayerGroup} */
  historyLayerGroup;
  /** @type {Date} */
  currentHistoryStart;
  /** @type {Date} */
  currentHistoryEnd;
  /** @type {HaHistoryService} */
  historyService;
  /** @type {HaDateRangeService} */
  dateRangeManager;
  /** @type {HaLinkedEntityService} */
  linkedEntityService;
  /** @type {EntityHistory} */
  history;
  /** @type {number|null} @private */
  _updateTimeout;
  /** @type {Array<(() => void)|undefined>} removes our listeners from the services @private */
  _removeListeners = [];
  
  constructor(entity, historyService, dateRangeManager, linkedEntityService) {
    this.entity = entity;
    this.historyService = historyService;
    this.dateRangeManager = dateRangeManager;
    this.linkedEntityService = linkedEntityService;
  }

  get hasHistory() {
    return this.entity.config.hasHistory;
  }

  setup() {
    this.setupListeners();

    if (this.hasHistory) {
      this.historyLayerGroup = new LayerGroup();
      this.entity.map.addLayer(this.historyLayerGroup);         

      this.history?.update().flat().forEach((marker) => {
        marker.addTo(this.historyLayerGroup);
      });
    }
  }

  setupListeners() {
    if (this.entity.config.usingDateRangeManager) {
      Logger.debug(`[EntityHistoryManager] Using date range manager for ${this.entity.id}`);
      this._removeListeners.push(this.dateRangeManager.onDateRangeChange((range) => {
        this.setHistoryDates(range.start, range.end);
        this.refreshHistory();
      }));
    }

    if (this.entity.config.historyStartEntity) {
      Logger.debug(`[EntityHistoryManager] Using history start entity for ${this.entity.id}`);
      this._removeListeners.push(this.linkedEntityService.onStateChange(
        this.entity.config.historyStartEntity,
        (newState) => {
          try {
            const date = HaMapUtilities.getEntityHistoryDate(newState, this.entity.config.historyStartEntitySuffix);
            this.setHistoryDates(date, this.currentHistoryEnd);
            this.refreshHistory();
          } catch (e) {
            Logger.warn(`[EntityHistoryManager] Invalid history start state "${newState}" for ${this.entity.id}`, e);
          }
        }
      ));
    } else {
      Logger.debug(`[EntityHistoryManager] Using history start config for ${this.entity.id}`);
      this.currentHistoryStart = this.entity.config.historyStart;
    }

    if (this.entity.config.historyEndEntity) {
      Logger.debug(`[EntityHistoryManager] Using history end entity for ${this.entity.id}`);
      this._removeListeners.push(this.linkedEntityService.onStateChange(
        this.entity.config.historyEndEntity,
        (newState) => {
          try {
            const date = HaMapUtilities.getEntityHistoryDate(newState, this.entity.config.historyEndEntitySuffix);
            this.setHistoryDates(this.currentHistoryStart, date);
            this.refreshHistory();
          } catch (e) {
            Logger.warn(`[EntityHistoryManager] Invalid history end state "${newState}" for ${this.entity.id}`, e);
          }
        }
      ));
    } else {
      Logger.debug(`[EntityHistoryManager] Using history end config for ${this.entity.id}`);
      this.currentHistoryEnd = this.entity.config.historyEnd;
    }

    // Only open history/stream when the user actually configured history.
    // A 10s-ago fallback used to be sent for live marker updates; HA 2026.7+
    // rejects that start_time, the subscribe fails, and the marker never moves
    // (see #217). Live position now comes from hass.states on each render.
    if (!this.hasHistory) {
      Logger.debug(`[EntityHistoryManager] No history configured for ${this.entity.id}, skipping subscription`);
      return;
    }

    // Skip the initial subscription when dates will be provided dynamically.
    // The date range manager or linked entity callbacks will call refreshHistory()
    // with the proper dates shortly after init.
    if (!this.entity.config.usingDateRangeManager && !this.entity.config.historyStartEntity) {
      this.subscribeHistory(this.currentHistoryStart, this.currentHistoryEnd);
    } else {
      Logger.debug(`[EntityHistoryManager] Skipping initial subscription for ${this.entity.id}, waiting for dynamic dates`);
    }

  }

  setHistoryDates(start, end) {
    this.currentHistoryStart = start;
    this.currentHistoryEnd = end;
  }

  refreshHistory() {
    if (!this.hasHistory) {
      return;
    }
    Logger.debug(`[EntityHistoryManager] Refreshing history for ${this.entity.id}: ${this.currentHistoryStart} -> ${this.currentHistoryEnd}`);
    this.historyLayerGroup?.clearLayers();
    this.subscribeHistory(this.currentHistoryStart, this.currentHistoryEnd);
  }

  subscribeHistory(start, end) {
    if (!this.hasHistory) {
      Logger.debug(`[EntityHistoryManager] Skipping history subscription for ${this.entity.id}; no history configured`);
      return;
    }
    this.history = new EntityHistory(this.entity.id, this.entity.tooltip, this.entity.config.historyLineColor, this.entity.config.gradualOpacity, this.entity.config.historyShowDots, this.entity.config.historyShowLines, this.entity.hass?.config?.time_zone, this.entity.config.historyColorGradient);
    this.historyService.subscribe(this.entity.id, start, end, this.react.bind(this), this.entity.config.useBaseEntityOnly);
  }

  /** @param {TimelineEntry} entry */
  react = (entry) => {
    if(entry.originalEntityId != this.entity.id) {
      return;
    }

    if(this.hasHistory) {
      if (!this.history) {
        return;
      }
      this.history.react(entry);
      if (this._updateTimeout) clearTimeout(this._updateTimeout);
      this._updateTimeout = setTimeout(() => this.update(), 100);
    }
    this.entity.react(entry);
  }

  

  /** @returns {number} line width in pixels, from a width in pixels or meters ("0.14 m") */
  lineWeight() {
    const width = this.entity.config.historyLineWidth;
    const meters = parseFloat(String(width).match(/^\s*([\d.]+)\s*m\s*$/)?.[1]);
    if (meters > 0) {
      const map = this.entity.map;
      const metersPerPixel = 40075016.686 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** (map.getZoom() + 8);
      return Math.max(1, meters / metersPerPixel);
    }
    return Number(width) || 3;
  }

  update() {
    if(!this.hasHistory || !this.historyLayerGroup) {
      return;
    }
    if (HaMapUtilities.isZooming(this.entity.map)) {
      this.entity.map.once("zoomend", this.update, this);
      return;
    }
    this.history?.setWeight(this.lineWeight());
    this.history?.update().flat().forEach((marker) => {
      marker.addTo(this.historyLayerGroup);
    });
    this.entity.updateMarkerPosition();
  }

  cleanup() {
    if (this._updateTimeout) {
      clearTimeout(this._updateTimeout);
      this._updateTimeout = null;
    }
    this.entity.map?.off?.("zoomend", this.update, this);
    // Without this a change of the date range or a linked entity would load the
    // history of an entity that is no longer on the map.
    this._removeListeners.forEach((remove) => remove?.());
    this._removeListeners = [];
    this.historyService.unsubscribeEntity(this.entity.id);

    if (this.historyLayerGroup) {
      this.historyLayerGroup.remove();
      this.historyLayerGroup = null;
    }

    this.history = null;
  }

}
