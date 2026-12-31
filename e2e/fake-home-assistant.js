// The parts of Home Assistant that map-card touches, for the browser tests:
// stand-ins for the ha-* elements it renders, and a `hass` object with states
// and a history stream. Loaded by harness.html.

/**
 * Home Assistant's own elements are not on this page. Without a stand-in they
 * are empty inline elements, so the card's buttons could not be clicked.
 * @param {string} hostStyle
 * @returns {typeof HTMLElement}
 */
function standIn(hostStyle) {
  return class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" }).innerHTML = `<style>:host { ${hostStyle} }</style><slot></slot>`;
    }
  };
}

customElements.define("ha-card", standIn("display: block;"));
customElements.define("ha-icon-button", standIn("display: inline-block; width: 36px; height: 36px; cursor: pointer;"));
customElements.define("ha-icon", standIn("display: inline-block; width: 24px; height: 24px;"));

const HISTORY_POINTS = 12;

window.fakeHomeAssistant = {
  /** Every message the card subscribed to, in order. */
  subscriptions: [],

  /** Callbacks of the `subscribe_entities` subscriptions, with their entity ids. */
  entityListeners: [],

  /**
   * @param {{[entityId: string]: {state: string, attributes: object}}} states
   * @returns {object} what Home Assistant hands a card as `hass`
   */
  createHass(states) {
    const now = new Date().toISOString();
    const hass = {
      states: Object.fromEntries(Object.entries(states).map(([entityId, value]) => [
        entityId,
        { entity_id: entityId, last_changed: now, last_updated: now, ...value },
      ])),
      config: { time_zone: "Europe/Brussels" },
      themes: { darkMode: false },
      locale: { language: "en" },
      language: "en",
      panelUrl: "lovelace",
      hassUrl: (path) => path,
      formatEntityState: (stateObj) => stateObj.state,
      formatEntityAttributeValue: (stateObj, attribute) => String(stateObj.attributes[attribute]),
      callWS: async () => ({}),
      connection: {
        subscribeMessage: (callback, message) => {
          this.subscriptions.push(message);
          if (message.type === "render_template") {
            const result = message.template.replace(/{%.*%}/, "rendered");
            setTimeout(() => callback({ result }), 20);
          }
          if (message.type === "history/stream") {
            setTimeout(() => callback({ states: this.history(hass, message.entity_ids) }), 20);
          }
          if (message.type === "subscribe_entities") {
            this.entityListeners.push({ callback, entityIds: message.entity_ids });
            const added = message.entity_ids.map((id) => [id, { s: hass.states[id]?.state }]);
            setTimeout(() => callback({ a: Object.fromEntries(added) }), 20);
          }
          return Promise.resolve(() => {});
        },
      },
    };
    return hass;
  },

  /**
   * Changes the state of entities, the way Home Assistant does: the card gets a
   * new `hass`, and whoever subscribed to an entity a message.
   * @param {{[entityId: string]: string}} changes the new state per entity
   */
  setStates(changes) {
    const { hass } = window.card;
    const states = { ...hass.states };
    for (const [entityId, state] of Object.entries(changes)) {
      states[entityId] = { ...states[entityId], state };
      this.entityListeners
        .filter(({ entityIds }) => entityIds.includes(entityId))
        .forEach(({ callback }) => callback({ c: { [entityId]: { "+": { s: state } } } }));
    }
    window.card.hass = { ...hass, states };
  },

  /**
   * A trail for every entity that has a location: it comes in from the west
   * and ends where the entity is now.
   * @param {object} hass
   * @param {string[]} entityIds
   * @returns {{[entityId: string]: object[]}} states as the history stream sends them
   */
  history(hass, entityIds) {
    const end = Date.now() / 1000;
    const trails = {};
    for (const entityId of entityIds) {
      const { latitude, longitude } = hass.states[entityId]?.attributes ?? {};
      if (latitude == null || longitude == null) {
        continue;
      }
      trails[entityId] = Array.from({ length: HISTORY_POINTS }, (_, index) => {
        const stepsBack = HISTORY_POINTS - 1 - index;
        return {
          s: hass.states[entityId].state,
          a: { latitude: latitude + 0.0003 * Math.sin(stepsBack), longitude: longitude - 0.0004 * stepsBack },
          lu: end - stepsBack * 300,
        };
      });
    }
    return trails;
  },

  /**
   * Puts a card on the page, the way a dashboard does.
   * @param {object} config the card's YAML, as an object
   * @param {{[entityId: string]: {state: string, attributes: object}}} states
   */
  async mountCard(config, states) {
    await customElements.whenDefined("map-card");
    const card = document.createElement("map-card");
    card.setConfig(config);
    card.hass = this.createHass(states);
    document.body.appendChild(card);
    window.card = card;
  },
};
