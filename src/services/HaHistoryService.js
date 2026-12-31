import TimelineEntry from "../models/TimelineEntry.js"
import Logger from "../util/Logger.js"


export default class HaHistoryService {  

  connection = {};

  constructor(hass) {  
    this.hass = hass;  
  }  

  /** 
   * @param {string} entityId
   * @param {Date} start  
   * @param {Date} end
   * @param {Function} f
   * @param {boolean} useBaseEntityOnly
   */
  subscribe(entityId, start, end, f, useBaseEntityOnly) {
    Logger.debug("[HaHistoryService]: Params entityId: " + entityId);
    Logger.debug("[HaHistoryService]: Params useBaseEntityOnly: " + useBaseEntityOnly);
    let trackerEntityIds;

    if (useBaseEntityOnly) {
      // Use only the base entity itself for tracking
      trackerEntityIds = [entityId];
      Logger.debug("[HaHistoryService]: tracking entity: " + entityId);
    } else {
      // Use the entity's device trackers if available. Not for a zone: its
      // device_trackers are the ones inside it right now, and following those
      // moves the zone to one of its visitors (#307).
      const deviceTrackers = entityId.startsWith("zone.")
        ? []
        : this.hass.states[entityId]?.attributes?.device_trackers ?? [];
      // Copy: pushing onto the attribute array would mutate the hass state
      // object and add the entity again on every subscribe.
      trackerEntityIds = [...deviceTrackers, entityId];
      Logger.debug("[HaHistoryService]: tracking following entities " + trackerEntityIds + " for entity: " + entityId);
    }

    try {
      if (!start || !(start instanceof Date) || isNaN(start.getTime())) {
        Logger.error(`[HaHistoryService] Invalid start date for entity ${entityId}: ${start}`);
        return;
      }

      const params = {  
        type: 'history/stream',  
        entity_ids: trackerEntityIds,
        significant_changes_only: false,
        start_time: start.toISOString()
      };

      if (end) {
        params.end_time = end.toISOString();
      }

      if(this.connection[entityId]) this.unsubscribeEntity(entityId);

      const sub = this.hass.connection.subscribeMessage(
        (message) => {
          // Messages can still come in after unsubscribing, until Home Assistant
          // has handled that. They would mix the previous range into this one.
          if (this.connection[entityId] !== sub) {
            return;
          }
          // entities providing results
          Object.entries(message?.states ?? {}).forEach(([messageEntityId, value]) => {
            // Each entity can return own results
            value?.forEach((state) => {
              // Get states from each
              if(state?.a?.latitude != null && state?.a?.longitude != null) {
                Logger.debug("[HaHistoryService]: received new msg for entity id: " + messageEntityId + " for entity: " + entityId);
                f(new TimelineEntry(new Date(state.lu * 1000), entityId, messageEntityId, state));
              } else {
                // Common: a tracker that was unavailable or only knew its zone
                Logger.debug("[HaHistoryService]: received new msg without latitude/longitude for entity id: " + entityId);
              }
            });
          });
          
        },
        params);
      this.connection[entityId] = sub;
      sub.catch((error) => {
        Logger.error(`[HaHistoryService] Subscription rejected by server for entity ${entityId} (start_time: ${params.start_time}, end_time: ${params.end_time ?? 'now'}): ${JSON.stringify(error)}`, error);
        if (this.connection[entityId] === sub) {
          this.connection[entityId] = undefined;
        }
      });
      Logger.debug(`[HaHistoryService] successfully subscribed to history from ${entityId} showing ${params.start_time} till ${params.end_time ?? 'now'}`);
      Logger.debug(`[HaHistoryService] ${entityId} is connected to ${trackerEntityIds.length} location sources.`);
    } catch (error) {        
      Logger.error(`Error retrieving history for entity ${entityId}: ${error}`, error);  
    }  
  }  

  unsubscribe() {
    for (const entityId in this.connection) {
      this.unsubscribeEntity(entityId);
    }
  }

  unsubscribeEntity(entityId) {
      this.connection[entityId]?.then((unsub) => unsub?.()).catch?.(() => {});
      this.connection[entityId] = undefined;
      Logger.debug("[HaHistoryService] unsubscribed history for " + entityId);
  }
}