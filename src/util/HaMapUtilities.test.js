import HaMapUtilities from './HaMapUtilities';
import L from 'leaflet';
import { describe, expect, it, jest, afterEach } from '@jest/globals';

describe('HaMapUtilities', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('isZooming', () => {
    it('is true during an animated zoom or a pinch', () => {
      expect(HaMapUtilities.isZooming({ _animatingZoom: true, touchZoom: {} })).toBe(true);
      expect(HaMapUtilities.isZooming({ _animatingZoom: false, touchZoom: { _zooming: true } })).toBe(true);
    });

    it('is false otherwise, also without touch zoom', () => {
      expect(HaMapUtilities.isZooming({ _animatingZoom: false, touchZoom: { _zooming: false } })).toBe(false);
      expect(HaMapUtilities.isZooming({})).toBe(false);
    });
  });

  describe('convertToAbsoluteDate', () => {
    it('returns null for "now"', () => {
      expect(HaMapUtilities.convertToAbsoluteDate('now')).toBeNull();
    });

    it('parses relative time strings', () => {
      const before = Date.now();
      const d = HaMapUtilities.convertToAbsoluteDate('2 hours ago');
      const diffMs = before - d.getTime();
      expect(diffMs).toBeGreaterThanOrEqual(2 * 3600 * 1000 - 1000);
      expect(diffMs).toBeLessThanOrEqual(2 * 3600 * 1000 + 1000);
    });

    it('parses ISO dates and throws on invalid input', () => {
      expect(HaMapUtilities.convertToAbsoluteDate('2026-01-15T12:00:00Z').toISOString()).toBe('2026-01-15T12:00:00.000Z');
      expect(() => HaMapUtilities.convertToAbsoluteDate('not-a-date')).toThrow(/Invalid input string/);
    });
  });

  describe('renderWarningOnMap / removeWarningOnMap', () => {
    it('reuses one attribution control per map, deduplicates messages, and removes control when empty', () => {
      const control = {
        addTo: jest.fn(),
        addAttribution: jest.fn(),
        removeAttribution: jest.fn(),
      };
      control.addTo.mockReturnValue(control);
      jest.spyOn(L.control, 'attribution').mockReturnValue(control);
      const map = { removeControl: jest.fn() };

      HaMapUtilities.renderWarningOnMap(map, 'warn 1');
      HaMapUtilities.renderWarningOnMap(map, 'warn 1');
      HaMapUtilities.renderWarningOnMap(map, 'warn 2');

      expect(L.control.attribution).toHaveBeenCalledTimes(1);
      expect(control.addAttribution).toHaveBeenCalledTimes(2);

      HaMapUtilities.removeWarningOnMap(map, 'warn 1');
      expect(map.removeControl).not.toHaveBeenCalled();

      HaMapUtilities.removeWarningOnMap(map, 'warn 2');
      expect(map.removeControl).toHaveBeenCalledWith(control);
    });
  });

  describe('getEntityLatLng', () => {
    it('reads direct lat/lng and falls back to person device_trackers', () => {
      const states = {
        'device_tracker.direct': { attributes: { latitude: 10, longitude: 20 } },
        'person.alice': { attributes: { device_trackers: ['device_tracker.empty', 'device_tracker.direct'] } },
        'device_tracker.empty': { attributes: {} },
        'person.lost': { attributes: { device_trackers: ['device_tracker.empty'] } },
      };

      expect(HaMapUtilities.getEntityLatLng('device_tracker.direct', states)).toEqual([10, 20]);
      expect(HaMapUtilities.getEntityLatLng('person.alice', states)).toEqual([10, 20]);
      expect(HaMapUtilities.getEntityLatLng('person.lost', states)).toBeNull();
    });
  });

  describe('isHistoryEntityConfig & getEntityHistoryDate', () => {
    it('distinguishes entity configs from ISO timestamps', () => {
      expect(HaMapUtilities.isHistoryEntityConfig('input_datetime.start')).toBe(true);
      expect(HaMapUtilities.isHistoryEntityConfig({ entity: 'sensor.hours' })).toBeTruthy();
      expect(HaMapUtilities.isHistoryEntityConfig('2026-01-01T00:00:00.000Z')).toBe(false);
    });

    it('defaults numeric states to hours ago and parses ISO strings directly', () => {
      const numeric = HaMapUtilities.getEntityHistoryDate(3, undefined);
      expect(numeric).toBeInstanceOf(Date);
      const iso = HaMapUtilities.getEntityHistoryDate('2026-06-01T00:00:00Z', undefined);
      expect(iso.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    });
  });
});
