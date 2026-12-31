import L from 'leaflet';
const warningControls = new WeakMap();

/**
 * Shared utility methods for HaMapCard
 */
export default class HaMapUtilities {

  static convertToAbsoluteDate(inputStr) {  
    // Check if the input string is a relative timestamp  
    const relativeTimePattern = /^\d+\s+(second|minute|hour|day|week|month|year)s?\s+ago$/i;  
    if (inputStr === 'now') {
      return null;
    } else if (relativeTimePattern.test(inputStr)) {  
      // Split the input string into parts  
      const parts = inputStr.trim().split(/\s+/);  

      // Get the number and the unit of time  
      const num = parseInt(parts[0]);  
      const unit = parts[1].toLowerCase();  

      // Create a new Date object for the current time  
      const date = new Date();  

      // Subtract the appropriate amount of time  
      if (unit.startsWith('second')) {  
          date.setSeconds(date.getSeconds() - num);  
      } else if (unit.startsWith('minute')) {  
          date.setMinutes(date.getMinutes() - num);  
      } else if (unit.startsWith('hour')) {  
          date.setHours(date.getHours() - num);  
      } else if (unit.startsWith('day')) {  
          date.setDate(date.getDate() - num);  
      } else if (unit.startsWith('week')) {  
        date.setDate(date.getDate() - num * 7);  
      } else if (unit.startsWith('month')) {  
          date.setMonth(date.getMonth() - num);  
      } else if (unit.startsWith('year')) {  
          date.setFullYear(date.getFullYear() - num);  
      }    
      return date;  
    } else {  
      // If the input string is not a relative timestamp, try to parse it as an absolute date  
      const date = new Date(inputStr);  
      if (isNaN(date.getTime())) {  
        // If the date could not be parsed, throw an error  
        throw new Error("Invalid input string for Date: " + inputStr);  
      } else {  
        return date;  
      }  
    }  
  }

  // Show error message
  static renderWarningOnMap(map, message) {
    let warningState = warningControls.get(map);

    if (!warningState) {
      const control = L.control.attribution({
        prefix: '⚠️'
      }).addTo(map);

      warningState = {
        control,
        messages: new Set()
      };

      warningControls.set(map, warningState);
    }

    // Don't add the same warning more than once.
    if (warningState.messages.has(message)) {
      return;
    }

    warningState.control.addAttribution(message);
    warningState.messages.add(message);
  }

  // Hide error message
  static removeWarningOnMap(map, message) {
    const warningState = warningControls.get(map);

    if (!warningState || !warningState.messages.has(message)) {
      return;
    }

    warningState.control.removeAttribution(message);
    warningState.messages.delete(message);

    // If there are no warnings left, remove the warning control entirely.
    if (warningState.messages.size === 0) {
      map.removeControl(warningState.control);
      warningControls.delete(map);
    }
  }

  // Get Lat/Lng of entity. Some entities such as "person" define device_trackers allowing
  // multiple lat/lng sources to be used. This method will call down through these looking for a
  // lat/lng value if none is defined on the parent entity.
  static getEntityLatLng(entityId, states) {
    let entity = states?.[entityId];

    // Do we have Lng/Lat directly?
    if (entity?.attributes?.latitude != null && entity?.attributes?.longitude != null) {
        return [entity.attributes.latitude, entity.attributes.longitude];
    }

    // If any, see if we can get a lng/lat from one instead
    const subTrackerIds = states?.[entityId]?.attributes?.device_trackers ?? []
    for(let t=0; t<subTrackerIds.length; t++) {
      entity = states[subTrackerIds[t]];
      if (entity?.attributes?.latitude != null && entity?.attributes?.longitude != null) {
          return [entity.attributes.latitude, entity.attributes.longitude];
      }
    }

    // :(
    return null;
  }

  // entity path or object with an entity:
  static isHistoryEntityConfig(value) {
    return (
        value &&
        (typeof value == 'object' && value['entity']) ||
        (typeof value == 'string' && (value.includes('.') && !value.includes("000Z")))
      );
  }

  // Leaflet places paths drawn during an animated zoom or a pinch for the
  // intermediate zoom inside the already scaled layer, misplacing them until
  // the zoom ends. Leaflet has no public flag for this.
  static isZooming(map) {
    return Boolean(map._animatingZoom || map.touchZoom?._zooming);
  }

  // A map shows nothing until it is given a center and a zoom, and Leaflet
  // throws when asked for its bounds. It has no public flag for this either.
  static hasView(map) {
    return Boolean(map._loaded);
  }

  static getEntityHistoryDate(state, suffix) {
      // A number can have decimals, such as the "5.0" of an input_number.
      if (!isNaN(state)) {
        state = parseInt(state);
      }
      // If state isn't set, defualt to hours ago is value is numeric.
      // If its not numeric, default to no suffix as likely is already be a date.
      suffix = suffix ?? (!isNaN(state) ? 'hours ago' : '');
      const value = state + (suffix ? ' ' + suffix : '');
      return HaMapUtilities.convertToAbsoluteDate(value);
  }
}