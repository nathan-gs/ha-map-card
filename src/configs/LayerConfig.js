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
   * Icon shown on the button while the layer is hidden, or null to use buttonIcon
   * in both states (the button is then highlighted while the layer is shown).
   * @type {string|null}
   */
  buttonIconOff;
  /**
   * false keeps this layer's tiles in their own colours in dark mode.
   * @type {boolean}
   */
  darkModeFilter;

  historyProperty;
  historySource;
  historyForceMidnight;
  historySourceSuffix;
  /**
   * The card's history_start, for a layer whose historySource is auto.
   * @type {string|Date|object|null}
   */
  historyStart;

  constructor(url, options, historyConfig, attribution = null, name = null, visible = true, button = null, darkModeFilter = true, historyStart = null) {
    this.url = url;
    this.options = {...{attribution: attribution, referrerPolicy: "origin-when-cross-origin"}, ...options};
    this.name = name || null;
    this.visible = visible !== false;
    // button: true for the default icon, an icon such as mdi:satellite-variant,
    // or { on, off } for one icon per state, e.g. satellite vs map.
    const icon = (value) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);
    this.buttonIconOff = null;
    if (button === true) {
      this.buttonIcon = LayerConfig.DEFAULT_BUTTON_ICON;
    } else if (button && typeof button === "object" && !Array.isArray(button) && (icon(button.on) || icon(button.off))) {
      this.buttonIcon = icon(button.on) ?? LayerConfig.DEFAULT_BUTTON_ICON;
      this.buttonIconOff = icon(button.off);
    } else {
      this.buttonIcon = icon(button);
    }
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
    this.historyStart = historyStart;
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