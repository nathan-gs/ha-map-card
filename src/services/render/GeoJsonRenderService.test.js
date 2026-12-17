import GeoJsonRenderService from './GeoJsonRenderService';
import GeoJsonLayerConfig from '../../configs/GeoJsonLayerConfig';
import L from 'leaflet';
import { describe, expect, it, jest } from '@jest/globals';

jest.mock('../../util/Logger');

describe('GeoJsonRenderService', () => {
  it('should only reload a layer when its entity state changes', () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const zone = { attributes: { geojson: { type: 'Point', coordinates: [0, 0] } } };
    const service = new GeoJsonRenderService({}, { states: { 'sensor.zone': zone } }, [new GeoJsonLayerConfig({ entity: 'sensor.zone' })]);
    service.setup();

    service.render({ states: { 'sensor.zone': zone } });
    service.render({ states: { 'sensor.zone': zone, 'sensor.other': {} } });
    expect(layer.addData).toHaveBeenCalledTimes(1);

    service.render({ states: { 'sensor.zone': { ...zone } } });
    expect(layer.addData).toHaveBeenCalledTimes(2);
  });

  it('fetches and renders an external GeoJSON url once (#117)', async () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const geojson = { type: 'FeatureCollection', features: [] };
    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(geojson),
    });

    try {
      const service = new GeoJsonRenderService({}, { states: {} }, [new GeoJsonLayerConfig({ url: '/local/zones.geojson' })]);
      service.setup();

      service.render({ states: {} });
      service.render({ states: {} });
      await new Promise((r) => setTimeout(r, 0));

      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expect(layer.addData).toHaveBeenCalledWith(geojson);
      service.cleanup();
      expect(layer.remove).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('supports multiple GeoJSON layers from the same entity with different nested attributes', () => {
    const layer1 = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    const layer2 = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValueOnce(layer1).mockReturnValueOnce(layer2);

    const route0 = { type: 'LineString', coordinates: [[0, 0], [1, 1]] };
    const route1 = { type: 'LineString', coordinates: [[2, 2], [3, 3]] };
    const hass = {
      states: {
        'sensor.routes': {
          attributes: {
            routes: [{ geometry: route0 }, { geometry: route1 }],
          },
        },
      },
    };
    const service = new GeoJsonRenderService({}, hass, [
      new GeoJsonLayerConfig({ entity: 'sensor.routes', attribute: 'routes[0].geometry' }),
      new GeoJsonLayerConfig({ entity: 'sensor.routes', attribute: 'routes[1].geometry' }),
    ]);

    service.setup();
    expect(service.layers.size).toBe(2);

    service.render(hass);
    expect(layer1.addData).toHaveBeenCalledWith(route0);
    expect(layer2.addData).toHaveBeenCalledWith(route1);

    service.cleanup();
    expect(layer1.remove).toHaveBeenCalledTimes(1);
    expect(layer2.remove).toHaveBeenCalledTimes(1);
  });

  it('normalizes stringified GeoJSON, coordinates-only objects, and coordinate arrays', () => {
    const service = new GeoJsonRenderService({}, { states: {} }, []);

    expect(service._normalizeGeoJson('{"type":"Point","coordinates":[1,2]}')).toEqual({
      type: 'Point',
      coordinates: [1, 2],
    });
    expect(service._normalizeGeoJson('{invalid json')).toBeNull();

    expect(service._normalizeGeoJson({ coordinates: [1, 2] }).geometry).toEqual({
      type: 'Point',
      coordinates: [1, 2],
    });
    expect(service._normalizeGeoJson({ coordinates: [[1, 2], [3, 4]] }).geometry).toEqual({
      type: 'LineString',
      coordinates: [[1, 2], [3, 4]],
    });
    expect(service._normalizeGeoJson({ coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }).geometry).toEqual({
      type: 'Polygon',
      coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]],
    });
    expect(service._normalizeGeoJson([[1, 2], [3, 4]]).geometry).toEqual({
      type: 'LineString',
      coordinates: [[1, 2], [3, 4]],
    });
    expect(service._normalizeGeoJson({ unrelated: true })).toBeNull();
  });

  it('clears layer when entity disappears and handles fetch HTTP errors', async () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const service = new GeoJsonRenderService({}, { states: {} }, [new GeoJsonLayerConfig({ entity: 'sensor.missing' })]);
    service.setup();
    service.render({ states: { 'sensor.missing': { attributes: { geojson: { type: 'Point', coordinates: [0, 0] } } } } });
    expect(layer.addData).toHaveBeenCalledTimes(1);

    service.render({ states: {} });
    expect(layer.clearLayers).toHaveBeenCalledTimes(2);

    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });
    try {
      const urlService = new GeoJsonRenderService({}, { states: {} }, [new GeoJsonLayerConfig({ url: '/local/missing.json' })]);
      urlService.setup();
      urlService.render({ states: {} });
      await new Promise((r) => setTimeout(r, 0));
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = origFetch;
    }
    expect(service._getNestedValue([{ geometry: { type: 'Point' } }], '[0].geometry')).toEqual({ type: 'Point' });
  });
});
