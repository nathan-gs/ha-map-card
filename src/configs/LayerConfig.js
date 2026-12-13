import Logger from "../util/Logger";

export default class LayerConfig {
  static DEFAULT_BUTTON_ICON = "mdi:layers";

  /** Class put on a layer's container to keep its tiles out of the dark mode filter. */
  static NO_DARK_FILTER_CLASS = "map-card-no-dark-filter";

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
  /**
   * false keeps this layer's tiles in their own colours in dark mode.
   * @type {boolean}
   */
  darkModeFilter;

  historyProperty;
  historySource;
  historyForceMidnight;
  historySourceSuffix;

  constructor(url, options, historyConfig, attribution = null, name = null, visible = true, button = null, darkModeFilter = true) {
    this.url = url;
    this.options = {...{attribution: attribution, referrerPolicy: "origin-when-cross-origin"}, ...options};
    this.name = name || null;
    this.visible = visible !== false;
    // button: true for the default icon, or an icon such as mdi:satellite-variant
    this.buttonIcon = button === true
      ? LayerConfig.DEFAULT_BUTTON_ICON
      : (typeof button === "string" && button.trim() !== "" ? button.trim() : null);
    this.darkModeFilter = darkModeFilter !== false;
    if (!this.darkModeFilter) {
      // Leaflet puts options.className on the layer's container, which the
      // card's stylesheet uses to skip the dark mode filter for these tiles.
      this.options.className = [this.options.className, LayerConfig.NO_DARK_FILTER_CLASS]
        .filter((c) => typeof c === "string" && c.trim() !== "")
        .join(" ");
    }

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