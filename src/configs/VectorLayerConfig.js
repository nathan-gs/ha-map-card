import VectorStyleConfig from "./VectorStyleConfig.js";
import Logger from "../util/Logger.js";

export default class VectorLayerConfig {
  /** @type {VectorStyleConfig} */
  style;
  /** @type {object} */
  options;
  /** @type {string|null} */
  name;
  /** @type {boolean} */
  visible;

  /**
   * @param {string|object} inputConfig
   */
  constructor(inputConfig) {
    if (typeof inputConfig === "string") {
      this.style = new VectorStyleConfig(inputConfig);
      this.options = {};
      this.name = null;
      this.visible = true;
    } else if (inputConfig !== null && typeof inputConfig === "object") {
      const styleInput = inputConfig.style ?? inputConfig.url;
      if (styleInput == null) {
        throw new Error("vector_layers entry must specify 'style' (or 'url').");
      }
      this.style = new VectorStyleConfig(styleInput);
      this.options = { ...(inputConfig.options ?? {}) };
      this.name = inputConfig.name || null;
      this.visible = inputConfig.visible !== false;
    } else {
      throw new Error("Invalid vector_layers entry.");
    }

    Logger.debug(`[VectorLayerConfig]: created with name: ${this.name}, visible: ${this.visible}`);
  }
}
