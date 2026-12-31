import EntitiesRenderService from "./EntitiesRenderService";
import Map from 'leaflet';
import HaMapUtilities from '../../util/HaMapUtilities.js';  
import Logger from "../../util/Logger.js";

export default class InitialViewRenderService {

  hass;
  config;
  /** @type {EntitiesRenderService} */
  entitiesRenderService;
  /** @type {Map} */
  map;
  /** @type {ResizeObserver|null} */
  _resizeObserver = null;
  /**
   * Whether the view still has to be set: focus_entity has no position yet, or
   * there was nothing to fit the map to.
   * @type {boolean}
   */
  _isViewPending = false;

  constructor(map, config, hass, entitiesRenderService) {
    this.map = map;
    this.config = config;
    this.hass = hass;
    this.entitiesRenderService = entitiesRenderService;
  }

  setup() {
    Logger.debug("[InitialViewRenderService] Setting up initial view");
    const container = this.map?.getContainer();

    if (!container) return;

    this.cleanup();

    // If the container is already sized, apply the view immediately. Otherwise,
    // use a one-shot ResizeObserver to wait for the browser to lay out the
    // container, then apply the view once real dimensions are available.
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      this._applyInitialView();
    } else {
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        if (this._resizeObserver === observer) {
          this._resizeObserver = null;
        }
        try {
          if (this.map?.getContainer()?.isConnected) {
            this.map.invalidateSize();
            this._applyInitialView();
          }
        } catch (e) {
          Logger.debug("[InitialViewRenderService] Map no longer available, skipping initial view", e);
        }
      });
      this._resizeObserver = observer;
      observer.observe(container);
    }
  }

  cleanup() {
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  _applyInitialView() {
    let latLng;
    try {
      latLng = this.getConfiguredLatLong(this.config, this.hass);
      this._isViewPending = false;
      HaMapUtilities.removeWarningOnMap(this.map, this._focusWarning);
    } catch (e) {
      // A device tracker can be without a position for a while, for example
      // after a restart of Home Assistant. Until it has one, show x/y or, if
      // those are not set, fit the entities.
      Logger.warn("[InitialViewRenderService] Unable to focus on " + this.config.focusEntity, e);
      HaMapUtilities.renderWarningOnMap(this.map, this._focusWarning);
      latLng = this._getConfiguredCenter(this.config);
      this._isViewPending = true;
    }

    if (latLng) {
      Logger.debug("[InitialViewRenderService] Setting up initial view to " + latLng);
      if (typeof this.entitiesRenderService?.runAutoFit === 'function') {
        this.entitiesRenderService.runAutoFit(() => {
          this.map.setView(latLng, this.config.zoom);
        });
      } else {
        this.map.setView(latLng, this.config.zoom);
      }
      return;
    }
    this._fitEntities();
  }

  _fitEntities() {
    this.entitiesRenderService.setInitialView();
    this._isViewPending = Boolean(this.config.focusEntity) || !HaMapUtilities.hasView(this.map);
  }

  get _focusWarning() {
    return `Focus entity: ${this.config.focusEntity} has no location`;
  }

  render(hass) {
    if (hass) {
      this.hass = hass;
    }
    // While there is an observer, the map has no size yet to set a view with.
    if (!this._isViewPending || this._resizeObserver) {
      return;
    }
    if (this.config.focusEntity && HaMapUtilities.getEntityLatLng(this.config.focusEntity, this.hass?.states)) {
      this._applyInitialView();
    } else if (!HaMapUtilities.hasView(this.map)) {
      this._fitEntities();
    }
  }

  /**
   * Get latLng based on configuration
   * - Return x/y of focused entity if provided
   * - Return specific x/y if set
   * - Return null (default behavior)
   * @param {object} config
   * @param {object} hass
   * @returns {[number, number]|null}
   */
  getConfiguredLatLong(config, hass) {
    if (config.focusEntity) {
      return this.getFocusedEntityLatLng(config.focusEntity, hass);
    }

    return this._getConfiguredCenter(config);
  }

  /**
   * @param {object} config
   * @returns {[number, number]|null} x/y, or null when they are not both set
   */
  _getConfiguredCenter(config) {
    return Number.isFinite(config.x) && Number.isFinite(config.y) ? [config.x, config.y] : null;
  }

  /**
   *
   * @param {string} entityId
   * @param {object} hass
   * @returns {[number, number]}
   */
  getFocusedEntityLatLng(entityId, hass) {
    const entity = hass.states[entityId];

    if (!entity) {
      throw new Error(`Entity ${entityId} not found`);
    }

    // Get lat/lng (inc sub trackers)
    const latLng = HaMapUtilities.getEntityLatLng(entityId, hass.states);
    if (latLng) return latLng;

    // Unable to find
    throw new Error(`Entity ${entityId} has no longitude & latitude.`);
  }
}
