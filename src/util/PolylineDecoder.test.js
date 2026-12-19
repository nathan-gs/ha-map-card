import { decodePolyline, decodePolylineToGeoJson } from "./PolylineDecoder.js";
import { describe, expect, it } from "@jest/globals";

// Standard Google Encoded Polyline Algorithm reference example
const GOOGLE_SAMPLE = "_p~iF~ps|U_ulLnnqC_mqNvxq`@";

// Real Strava polyline snippet from issue #108 (Umeå, Sweden)
const STRAVA_SAMPLE = "u_rdKs{yzB{Au@oAmB{@{@iAaC}@mAo@qBs@S{AC";

describe("PolylineDecoder", () => {
  describe("decodePolyline", () => {
    it("decodes the standard Google reference polyline into [lng, lat] pairs", () => {
      expect(decodePolyline(GOOGLE_SAMPLE)).toEqual([
        [-120.2, 38.5],
        [-120.95, 40.7],
        [-126.453, 43.252],
      ]);
    });

    it("decodes a real Strava polyline from issue #108 accurately", () => {
      const coords = decodePolyline(STRAVA_SAMPLE);
      expect(coords).not.toBeNull();
      expect(coords.slice(0, 6)).toEqual([
        [20.29002, 63.83115],
        [20.29029, 63.83161],
        [20.29084, 63.83201],
        [20.29114, 63.83231],
        [20.29179, 63.83268],
        [20.29218, 63.83299],
      ]);
    });

    it("supports precision 6 (polyline6)", () => {
      // [lng: -120.2, lat: 38.5] and [lng: -120.95, lat: 40.7] at precision 6
      const polyline6 = "}|~_j@~|{dvE_c_lB~w`jA";
      const coords = decodePolyline(polyline6, 6);
      expect(coords).not.toBeNull();
      expect(coords).toHaveLength(2);
      // Verify precision scaling directly with known single-point delta:
      // 0, 0 is "??" at any precision; 0.000001, -0.000001 is "A@" at precision 6
      expect(decodePolyline("??A@", 6)).toEqual([
        [0, 0],
        [-0.000001, 0.000001],
      ]);
    });

    it("decodes zero coordinates cleanly", () => {
      expect(decodePolyline("??")).toEqual([[0, 0]]);
    });

    it("rejects empty, non-string, and invalid-precision inputs", () => {
      expect(decodePolyline("")).toBeNull();
      expect(decodePolyline(null)).toBeNull();
      expect(decodePolyline(undefined)).toBeNull();
      expect(decodePolyline(12345)).toBeNull();
      expect(decodePolyline(GOOGLE_SAMPLE, 0)).toBeNull();
      expect(decodePolyline(GOOGLE_SAMPLE, -5)).toBeNull();
      expect(decodePolyline(GOOGLE_SAMPLE, 5.5)).toBeNull();
      expect(decodePolyline(GOOGLE_SAMPLE, 8)).toBeNull();
    });

    it("rejects non-polyline strings such as plain words, JSON, and truncated varints", () => {
      expect(decodePolyline("unknown")).toBeNull();
      expect(decodePolyline("unavailable")).toBeNull();
      expect(decodePolyline("Home")).toBeNull();
      expect(decodePolyline("invalid json")).toBeNull();
      expect(decodePolyline('{"type":"Point","coordinates":[0,0]}')).toBeNull();
      expect(decodePolyline("line1\nline2")).toBeNull();
      // Unpaired single latitude value without longitude
      expect(decodePolyline("?")).toBeNull();
      // Out-of-range character (> 126)
      expect(decodePolyline("??\x7f")).toBeNull();
    });

    it("rejects decoded coordinates outside valid WGS84 lat/lng bounds", () => {
      // Encode latitude = 95.0 (> 90) at precision 5: 9500000 -> zigzag 19000000
      const encode = (num) => {
        let v = Math.round(num * 1e5);
        v = v < 0 ? ~(v << 1) : (v << 1);
        let out = "";
        while (v >= 0x20) {
          out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
          v >>= 5;
        }
        out += String.fromCharCode(v + 63);
        return out;
      };
      expect(decodePolyline(encode(95) + encode(0))).toBeNull();
      expect(decodePolyline(encode(0) + encode(185))).toBeNull();
      expect(decodePolyline(encode(-91) + encode(0))).toBeNull();
      expect(decodePolyline(encode(0) + encode(-181))).toBeNull();
    });
  });

  describe("decodePolylineToGeoJson", () => {
    it("returns a LineString Feature for multi-point polylines", () => {
      const feature = decodePolylineToGeoJson(GOOGLE_SAMPLE);
      expect(feature).toEqual({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [-120.2, 38.5],
            [-120.95, 40.7],
            [-126.453, 43.252],
          ],
        },
        properties: {},
      });
    });

    it("enforces minPoints default of 2 and allows single-point with minPoints: 1", () => {
      expect(decodePolylineToGeoJson("??")).toBeNull();
      expect(decodePolylineToGeoJson("??", 5, { minPoints: 1 })).toEqual({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [0, 0],
        },
        properties: {},
      });
    });

    it("decodes an array of polyline strings into a MultiLineString Feature", () => {
      const feature = decodePolylineToGeoJson([GOOGLE_SAMPLE, STRAVA_SAMPLE]);
      expect(feature.type).toBe("Feature");
      expect(feature.geometry.type).toBe("MultiLineString");
      expect(feature.geometry.coordinates).toHaveLength(2);
      expect(feature.geometry.coordinates[0]).toEqual([
        [-120.2, 38.5],
        [-120.95, 40.7],
        [-126.453, 43.252],
      ]);
      expect(feature.geometry.coordinates[1][0]).toEqual([20.29002, 63.83115]);
    });

    it("returns null if any element in a polyline array is invalid", () => {
      expect(decodePolylineToGeoJson([GOOGLE_SAMPLE, "not a polyline"])).toBeNull();
      expect(decodePolylineToGeoJson([])).toBeNull();
      expect(decodePolylineToGeoJson([123])).toBeNull();
    });
  });
});
