/**
 * Decoder for Google / Strava encoded polyline strings.
 *
 * Implements the Google Encoded Polyline Algorithm Format (precision 5 by
 * default, or 6 for Valhalla / OSRM / Mapbox polyline6) and converts decoded
 * coordinates into GeoJSON (`[longitude, latitude]` coordinate order).
 */

const MIN_POLYLINE_CHAR = 63;
const MAX_POLYLINE_CHAR = 126;
const CONTINUATION_BIT = 0x20;
const CHUNK_MASK = 0x1f;
const MAX_SHIFT = 30;

/**
 * Decode a single signed varint delta starting at `index`.
 * @param {string} encoded
 * @param {number} index
 * @returns {{ delta: number, nextIndex: number }|null}
 */
function decodeSignedValue(encoded, index) {
  let result = 0;
  let shift = 0;
  let pos = index;

  while (pos < encoded.length) {
    const code = encoded.charCodeAt(pos);
    if (code < MIN_POLYLINE_CHAR || code > MAX_POLYLINE_CHAR) {
      return null;
    }

    const byte = code - MIN_POLYLINE_CHAR;
    pos += 1;

    if (shift > MAX_SHIFT) {
      return null;
    }

    result |= (byte & CHUNK_MASK) << shift;
    shift += 5;

    if ((byte & CONTINUATION_BIT) === 0) {
      const delta = (result & 1) ? ~(result >> 1) : (result >> 1);
      return { delta, nextIndex: pos };
    }
  }

  // Reached end of string without a terminating byte (truncated varint).
  return null;
}

/**
 * Decode an encoded polyline string into GeoJSON `[lng, lat]` coordinate pairs.
 * Returns `null` when the input is not a valid encoded polyline.
 * @param {string} encoded
 * @param {number} [precision]
 * @returns {Array<[number, number]>|null}
 */
export function decodePolyline(encoded, precision = 5) {
  if (typeof encoded !== 'string' || encoded.length === 0) {
    return null;
  }
  if (!Number.isInteger(precision) || precision < 1 || precision > 7) {
    return null;
  }

  const factor = Math.pow(10, precision);
  const coordinates = [];
  let lat = 0;
  let lng = 0;
  let index = 0;

  while (index < encoded.length) {
    const latStep = decodeSignedValue(encoded, index);
    if (!latStep) {
      return null;
    }
    index = latStep.nextIndex;

    if (index >= encoded.length) {
      // Unpaired latitude without a matching longitude.
      return null;
    }

    const lngStep = decodeSignedValue(encoded, index);
    if (!lngStep) {
      return null;
    }
    index = lngStep.nextIndex;

    lat += latStep.delta;
    lng += lngStep.delta;

    const decodedLat = Number((lat / factor).toFixed(precision));
    const decodedLng = Number((lng / factor).toFixed(precision));

    if (
      !Number.isFinite(decodedLat) ||
      !Number.isFinite(decodedLng) ||
      decodedLat < -90 ||
      decodedLat > 90 ||
      decodedLng < -180 ||
      decodedLng > 180
    ) {
      return null;
    }

    // GeoJSON uses [longitude, latitude] order.
    coordinates.push([decodedLng, decodedLat]);
  }

  return coordinates.length > 0 ? coordinates : null;
}

/**
 * Decode an encoded polyline string (or array of encoded polyline strings)
 * into a GeoJSON Feature (`LineString`, `Point`, or `MultiLineString`).
 * @param {string|string[]} input
 * @param {number} [precision]
 * @param {{ minPoints?: number }} [options]
 * @returns {object|null}
 */
export function decodePolylineToGeoJson(input, precision = 5, { minPoints = 2 } = {}) {
  if (typeof input === 'string') {
    const coords = decodePolyline(input, precision);
    if (!coords || coords.length < minPoints) {
      return null;
    }
    if (coords.length === 1) {
      return {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: coords[0],
        },
        properties: {},
      };
    }
    return {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
      properties: {},
    };
  }

  if (Array.isArray(input) && input.length > 0 && input.every((item) => typeof item === 'string')) {
    const lines = [];
    for (const item of input) {
      const coords = decodePolyline(item, precision);
      if (!coords || coords.length < minPoints) {
        return null;
      }
      lines.push(coords);
    }
    return {
      type: 'Feature',
      geometry: {
        type: 'MultiLineString',
        coordinates: lines,
      },
      properties: {},
    };
  }

  return null;
}
