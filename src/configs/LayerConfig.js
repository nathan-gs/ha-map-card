import Logger from "../util/Logger";

export default class LayerConfig {
  static DEFAULT_BUTTON_ICON = "mdi:layers";

  /** @type {string} */
  url;
  /** @type {object} */
  options;
  /** @type {string|null} */
  name;
  /** @type {boolean} */
  visible;
  /**
   * Icon for a one-tap on-map button that shows and hides this layer, or null for no button.
   * @type {string|null}
   */
  buttonIcon;

  historyProperty;
  historySource;
  historyForceMidnight;
  historySourceSuffix;

  constructor(url, options, historyConfig, attribution = null, name = null, visible = true, button = null) {
    this.url = url;
    this.options = {...{attribution: attribution, referrerPolicy: "origin-when-cross-origin"}, ...options};
    this.name = name || null;
    this.visible = visible !== false;
    // button: true for the default icon, or an icon such as mdi:satellite-variant
    this.buttonIcon = button === true
      ? LayerConfig.DEFAULT_BUTTON_ICON
      : (typeof button === "string" && button.trim() !== "" ? button.trim() : null);

    // history: propName
    // history:
    //   property: dateTime - value to set
    //   source: entity.myEntity - source for data. Default to auto (inherit from parent)
    //   suffix:
    //   force_midnight:
    if (historyConfig) {
      // Default source
      this.historySource = 'auto';
      // Array type
      if (historyConfig.property) {
        this.historyProperty = historyConfig.property;
        this.historySource = historyConfig.source ?? this.historySource;
        this.historyForceMidnight = historyConfig.force_midnight ?? false;
        this.historySourceSuffix = historyConfig.suffix;
      } else {
        // Singular
        this.historyProperty = historyConfig;
      }
    }
    Logger.debug(
      `[LayerConfig]: created with url: ${this.url}, options: ${this.options}, historyProperty: ${this.historyProperty}, historySource: ${this.historySource}, historyForceMidnight: ${this.historyForceMidnight}, historySourceSuffix: ${this.historySourceSuffix}`
    );
  }
}