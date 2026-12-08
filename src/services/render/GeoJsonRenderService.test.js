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
});
