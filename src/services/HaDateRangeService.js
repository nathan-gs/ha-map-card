import Logger from "../util/Logger.js"


/**
 * Attempt to locate "energy-date-selection" component on the page to act as date range selector.
 * If found, subscribe to date changes triggered by it.
 */
export default class HaDateRangeService {  

  hass;
  // Give up if not found.
  TIMEOUT = 10000;
  listeners = [];
  /** Last date range received, for listeners that are added later. */
  range = null;
  pollStartAt;

  connection;
  _pollTimeout = null;
  _disconnected = false;
  
  constructor(hass) {
    // Store ref to HASS
    this.hass = hass;
    this.pollStartAt = Date.now();

   Logger.debug("[HaDateRangeService] initializing");
    // Get collection, once we have it subscribe to listen for date changes.
    this.getEnergyDataCollectionPoll(
      (con) => { this.onConnect(con); }
    );
  }

  // Once connected, subscribe to date range changes
  onConnect(energyCollection) {
    this.connection = energyCollection.subscribe(collection => { 
        Logger.debug("[HaDateRangeService] date range changed");
        this.range = collection;
        this.listeners.forEach(function(callback) { 
          callback(collection); 
        }); 
    });
    Logger.debug("[HaDateRangeService] Successfully connected to date range component");
  };

  // Wait for energyCollection to become available.
  getEnergyDataCollectionPoll(complete)
  {
      if (this._disconnected) {
        return;
      }
      let energyCollection = null;
      // Has HA inited collection
      if (this.hass.connection['_energy']) {
        energyCollection =  this.hass.connection['_energy'];
      }
      if (this.hass.panelUrl && this.hass.connection['_energy_' + this.hass.panelUrl]) {
        energyCollection =  this.hass.connection['_energy_'+ this.hass.panelUrl];
      }
       
      if (energyCollection) {
        complete(energyCollection);
      } else if (Date.now() - this.pollStartAt > this.TIMEOUT) {
        Logger.error('Unable to connect to energy date selector. Make sure to add a `type: energy-date-selection` card to this screen.');
      } else {
        this._pollTimeout = setTimeout(() => this.getEnergyDataCollectionPoll(complete), 100);
      }
  };

  /**
   * Register listener. It is called with the current date range, once that is
   * known, and with every change.
   * @param {(range: {start: Date, end: Date}) => void} method
   * @returns {() => void} removes the listener
   */
  onDateRangeChange(method) {
    this.listeners.push(method);

    // The date picker only reports changes from here on. Not right away, so
    // that the caller can finish its setup first.
    if (this.range) {
      Promise.resolve().then(() => {
        if (this.listeners.includes(method)) {
          method(this.range);
        }
      });
    }

    return () => {
      this.listeners = this.listeners.filter((listener) => listener !== method);
    };
  }

  disconnect(){
     this._disconnected = true;
     if (this._pollTimeout) {
       clearTimeout(this._pollTimeout);
       this._pollTimeout = null;
     }
     this.listeners = [];
     this.range = null;
     // Unsub
     if(this.connection) this.connection();
     Logger.debug("[HaDateRangeService] Disconnecting");
  }
}