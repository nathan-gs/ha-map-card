import Logger from "../util/Logger";

export default class FocusFollowConfig {

  /**
   * @type {string}
   * @private
   */
  selection = "none";

  /**
   * @type {number}
   * @private
   */
  pauseSeconds = 0;

  /**
   * @type {boolean}
   */
  includeHistory = false;

  /**
   * Optional max distance (meters) from focus center for entities included in fit bounds (#140).
   * @type {number}
   */
  radiusMeters = 0;

  constructor(config, pauseSeconds, includeHistory = false, radiusMeters = 0) {
    this.selection = ['refocus', 'contains', 'zoom', 'none'].includes(config) ? config : "none";
    const parsedPauseSeconds = Number(pauseSeconds);
    this.pauseSeconds = (!isNaN(parsedPauseSeconds) && parsedPauseSeconds > 0) ? parsedPauseSeconds : 0;
    this.includeHistory = Boolean(includeHistory);
    const parsedRadius = Number(radiusMeters);
    this.radiusMeters = (!isNaN(parsedRadius) && parsedRadius > 0) ? parsedRadius : 0;
    Logger.debug(`[FocusFollowConfig]: Setting up focus follow config with selection ${this.selection}, pauseSeconds ${this.pauseSeconds}, includeHistory ${this.includeHistory}, radiusMeters ${this.radiusMeters}`);
  }

  get isRefocus() {
    return this.selection == "refocus";
  }

  get isNone() {
    return this.selection == "none";
  }

  get isContains() {
    return this.selection == "contains";
  }

  get isZoomOnly() {
    return this.selection == "zoom";
  }

  get hasRadius() {
    return this.radiusMeters > 0;
  }

  get hasPause() {
    return this.pauseSeconds > 0;
  }

  get pauseMilliseconds() {
    return this.pauseSeconds * 1000;
  }

}