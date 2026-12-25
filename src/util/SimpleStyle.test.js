import L from 'leaflet';
import { describe, expect, it } from '@jest/globals';
import { featureStyle, pointToLayer, styleOptions, STYLE_PROPERTIES } from './SimpleStyle';

const polygon = (properties) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [] } });
const point = (properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [0, 0] } });

describe('SimpleStyle', () => {
  describe('featureStyle', () => {
    it('maps simplestyle properties to Leaflet options over the defaults', () => {
      const feature = polygon({
        stroke: '#006400', 'stroke-width': 2, 'stroke-opacity': 0.5,
        fill: '#00ff00', 'fill-opacity': 0.1
      });

      expect(featureStyle(feature, { color: 'red', weight: 3, fillOpacity: 0.2 })).toEqual({
        color: '#006400', weight: 2, opacity: 0.5, fillColor: '#00ff00', fillOpacity: 0.1
      });
    });

    it('keeps defaults for properties the feature does not set', () => {
      expect(featureStyle(polygon({ name: 'Lawn' }), { color: 'red', weight: 3 })).toEqual({ color: 'red', weight: 3 });
      expect(featureStyle({ type: 'Feature', geometry: { type: 'Polygon' } }, { color: 'red' })).toEqual({ color: 'red' });
    });

    it('ignores properties set to null', () => {
      expect(featureStyle(polygon({ stroke: null, 'stroke-width': null }), { color: 'red', weight: 3 })).toEqual({ color: 'red', weight: 3 });
    });

    it('fills with the line color unless the feature sets a fill', () => {
      expect(featureStyle(polygon({ stroke: '#006400' }), { fillColor: 'red' }).fillColor).toBe('#006400');
      expect(featureStyle(polygon({}), { fillColor: 'red' }).fillColor).toBe('red');
    });

    it('colors points by marker-color', () => {
      expect(featureStyle(point({ 'marker-color': '#123456', stroke: '#ffffff' }), { color: 'red' }))
        .toEqual({ color: '#123456', fillColor: '#123456' });
      expect(featureStyle({ properties: { 'marker-color': '#123456' }, geometry: { type: 'MultiPoint' } }, {}))
        .toEqual({ color: '#123456', fillColor: '#123456' });
    });
  });

  describe('pointToLayer', () => {
    it('draws a circle sized by marker-size without marker-icon', () => {
      const small = pointToLayer(point({ 'marker-size': 'small' }), L.latLng(1, 2), { color: 'red' });
      const medium = pointToLayer(point({}), L.latLng(1, 2), { color: 'red' });

      expect(small).toBeInstanceOf(L.CircleMarker);
      expect(small.options.radius).toBe(4);
      expect(medium.options.radius).toBe(6);
      expect(medium.options.color).toBe('red');
    });

    it('draws a rotated Home Assistant icon for marker-icon', () => {
      const feature = point({ 'marker-icon': 'mdi:home', 'marker-size': 'large', 'marker-rotation': 241 });

      const marker = pointToLayer(feature, L.latLng(1, 2), { color: '#123456', opacity: 0.5 });
      const icon = marker.options.icon.options.html;

      expect(marker).toBeInstanceOf(L.Marker);
      expect(marker.options.icon.options.iconSize).toEqual([36, 36]);
      expect(icon.tagName).toBe('HA-ICON');
      expect(icon.getAttribute('icon')).toBe('mdi:home');
      expect(icon.style.getPropertyValue('--mdc-icon-size')).toBe('36px');
      expect(icon.style.transform).toBe('rotate(241deg)');
      expect(icon.style.opacity).toBe('0.5');
      expect(marker.options.icon.options.tooltipAnchor).toEqual([0, -18]);
    });
  });

  describe('styleOptions', () => {
    it('styles rendered points by marker-color', () => {
      const layers = L.geoJSON(point({ 'marker-color': '#123456' }), styleOptions({ color: 'red' })).getLayers();

      expect(layers[0].options.color).toBe('#123456');
    });
  });

  it('lists every style property', () => {
    expect([...STYLE_PROPERTIES]).toEqual(expect.arrayContaining([
      'stroke', 'fill-opacity', 'marker-icon', 'marker-rotation'
    ]));
    expect(STYLE_PROPERTIES.has('marker-symbol')).toBe(false);
  });
});
