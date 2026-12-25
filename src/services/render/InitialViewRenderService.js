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
    const latLng = this.getConfiguredLatLong(this.config, this.hass);
    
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
    this.entitiesRenderService.setInitialView();
  }

  render(hass) {
    if (hass) {
      this.hass = hass;
    }
  }

  /**
   * Get latLng based on configuration
   * - Return specific x/y if set
   * - Return x/y of focused entity if provided
   * - Return null (default behavior)
   * @param {object} config
   * @param {object} hass
   * @returns {[number, number]|null}
   */
  getConfiguredLatLong(config, hass) {
    if (Number.isFinite(config.x) && Number.isFinite(config.y)) {
      return [config.x, config.y];
    }

    if (config.focusEntity) {
      return this.getFocusedEntityLatLng(config.focusEntity, hass);
    }

    // Default
    return null;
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
