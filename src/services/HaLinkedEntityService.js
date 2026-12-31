import Logger from "../util/Logger.js"

/**
 * Linked entity service
 */
export default class HaLinkedEntityService {  

  hass;
  connections = {};
  listeners = {};
  /** Last state received per entity, for listeners that are added later. */
  states = {};
  
  constructor(hass) {
    // Store ref to HASS
    this.hass = hass;
  }

  // Don't wait, we'll fire events when ready
  async setUpConnection(entity)
  {
    // Skip if already connected
    if (this.connections[entity]) return;

    // Setup listeners array for entity before subscribing
    if(!this.listeners[entity]) this.listeners[entity] = [];

    Logger.debug(`[HaLinkedEntityService] initializing connection for ${entity}`);
    const connection  = this.hass.connection.subscribeMessage(
        (message) => {
          let state = null;

          if(message.a) state = message.a[entity]?.s; // new?
          if(message.c) state = message.c[entity]?.['+']?.s; // change?

          if(state != null && state !== '') {
            // If state is a number, attempt to parse as int, otherwise assume is and pass thru direct
            state = isNaN(state) ? state : parseInt(state);

            Logger.debug(`[HaLinkedEntityService] ${entity} state updated to ${state}`);

            this.states[entity] = state;

            // Hit callback for all listeners listing to entities changes
            if (this.listeners[entity] && this.listeners[entity].length > 0) {
              this.listeners[entity].forEach(function(callback) {
                callback(state)
              });
            } 
          }
        },
        {
            type: "subscribe_entities",
            entity_ids: [entity],
        }
      );
      // Track connection for entity
      this.connections[entity] = connection;
      connection?.catch?.((error) => {
        Logger.warn(`[HaLinkedEntityService] Subscription failed for ${entity}`, error);
        if (this.connections[entity] === connection) {
          delete this.connections[entity];
          delete this.states[entity];
        }
      });
  }

  /**
   * Register listener. It is called with the current state, once that is known,
   * and with every change.
   * @param {string} entity
   * @param {(state: string|number) => void} method
   * @returns {() => void} removes the listener
   */
  onStateChange(entity, method) {
    // Setup connection if we need it.
    this.setUpConnection(entity);
    
    // Setup listeners array for entity
    if(!this.listeners[entity]) this.listeners[entity] = [];

    // Add callback
    this.listeners[entity].push(method);

    // Home Assistant sends the current state only once, when the connection is
    // made. A listener added after that gets it from here, but not right away,
    // so that the caller can finish its setup first.
    if (entity in this.states) {
      Promise.resolve().then(() => {
        if (this.listeners[entity]?.includes(method)) {
          method(this.states[entity]);
        }
      });
    }

    return () => {
      if (this.listeners[entity]) {
        this.listeners[entity] = this.listeners[entity].filter((listener) => listener !== method);
      }
    };
  }

  disconnect() {
    this.listeners = {};
    // Unsub
    for (const conn of Object.values(this.connections)) {
      conn?.then?.(unsub => unsub?.()).catch?.(() => {});
    }

    this.connections = {};
    this.states = {};
    Logger.debug("[HaLinkedEntityService] Disconnecting");
  }
}