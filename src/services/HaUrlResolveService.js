import Logger from "../util/Logger.js";
import HaLinkedEntityService from "./HaLinkedEntityService.js";
import {
  extractStatesEntities,
  hasTemplate,
  isSimpleTemplate,
  isStatesOnlyTemplate,
  resolveSimpleTemplate,
  subscribeRenderTemplate,
} from "../util/TemplateResolver.js";

export default class HaUrlResolveService {
  hass;
  /** @type {HaLinkedEntityService} */
  linkedEntityService;

  /** @type {object} */
  entityLayers = {};

  /** @type {object} */
  states = {};

  /** @type {Record<string, string>} */
  renderedTemplates = {};

  /** @type {Map<string, { layers: Set<object>, unsub: () => void }>} */
  templateSubscriptions = new Map();

  constructor(hass, linkedEntityService) {
    this.hass = hass;
    this.linkedEntityService = linkedEntityService;
  }

  /**
   * Resolve a URL or attribution template using `states()`, `state_attr()`,
   * or the latest Home Assistant `render_template` result.
   * @param {string} url
   * @returns {string}
   */
  resolveUrl(url) {
    if (typeof url !== "string" || !hasTemplate(url)) {
      return url;
    }
    // The latest result, for a template that Home Assistant renders. this.hass
    // is from when the card was set up, so an attribute can be outdated there.
    if (this.renderedTemplates[url] !== undefined) {
      return this.renderedTemplates[url];
    }
    if (isSimpleTemplate(url)) {
      return resolveSimpleTemplate(url, this.hass, {
        stateOverrides: this.states,
        warnMissing: true,
        logPrefix: "[HaUrlResolveService]",
        trim: false,
      });
    }
    return url;
  }

  /**
   * Extract all entity IDs referenced by `{{ states('...') }}` in a URL.
   * @param {string} url
   * @returns {string[]}
   */
  resolveEntities(url) {
    return extractStatesEntities(url);
  }

  /**
   * Register a layer so its URL updates whenever entities/templates in
   * `urlTemplate` change.
   * @param {{ setUrl: (url: string) => void }} layer
   * @param {string} urlTemplate
   */
  registerLayer(layer, urlTemplate) {
    if (!hasTemplate(urlTemplate)) {
      return;
    }

    // Fast path for simple `{{ states('...') }}` templates via HaLinkedEntityService
    if (isStatesOnlyTemplate(urlTemplate)) {
      const entities = this.resolveEntities(urlTemplate);

      entities.forEach((entity) => {
        this.entityLayers[entity] = this.entityLayers[entity] || new EntityLayers(entity, this);

        this.entityLayers[entity].layers.add(new LayerUrl(layer, urlTemplate));

        if (!this.entityLayers[entity].registered) {
          this.linkedEntityService.onStateChange(entity, (state) => {
            this.states[entity] = state;
            this.entityLayers[entity].update();
          });
          this.entityLayers[entity].registered = true;
        }
      });
      return;
    }

    // `state_attr(...)` and full Jinja2 templates subscribe via HA render_template
    let entry = this.templateSubscriptions.get(urlTemplate);
    if (!entry) {
      const layers = new Set();
      const unsub = subscribeRenderTemplate(this.hass, urlTemplate, (renderedUrl) => {
        this.renderedTemplates[urlTemplate] = renderedUrl;
        Logger.debug(`[HaUrlResolveService]: Updating layer template ${urlTemplate} to ${renderedUrl}`);
        layers.forEach((registeredLayer) => {
          registeredLayer.setUrl(renderedUrl);
        });
      });
      entry = { layers, unsub };
      this.templateSubscriptions.set(urlTemplate, entry);
    }
    entry.layers.add(layer);
  }

  /**
   * Deregister a layer from all entity and Jinja2 template updates.
   * @param {object} layer
   */
  deregisterLayer(layer) {
    Object.keys(this.entityLayers).forEach((entity) => {
      this.entityLayers[entity].layers = new Set(
        [...this.entityLayers[entity].layers].filter((layerUrl) => layerUrl.layer !== layer)
      );
    });

    for (const [template, entry] of this.templateSubscriptions.entries()) {
      entry.layers.delete(layer);
      if (entry.layers.size === 0) {
        entry.unsub();
        this.templateSubscriptions.delete(template);
      }
    }
  }

  /**
   * Unsubscribe all active `render_template` subscriptions on card teardown.
   */
  disconnect() {
    for (const entry of this.templateSubscriptions.values()) {
      entry.unsub();
    }
    this.templateSubscriptions.clear();
    this.entityLayers = {};
    this.renderedTemplates = {};
  }
}

class EntityLayers {
  constructor(entity, urlResolver) {
    this.entity = entity;
    this.layers = new Set();
    this.registered = false;
    this.urlResolver = urlResolver;
  }

  update() {
    this.layers.forEach((layer) => {
      const url = this.urlResolver.resolveUrl(layer.urlTemplate);
      Logger.debug(`[HaUrlResolveService]: Updating layer ${layer.urlTemplate} to ${url}`);

      layer.layer.setUrl(url);
    });
  }
}

class LayerUrl {
  constructor(layer, urlTemplate) {
    this.layer = layer;
    this.urlTemplate = urlTemplate;
  }
}
