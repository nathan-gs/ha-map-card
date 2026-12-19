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

  it('fills with a feature\'s own line color unless it sets a fill', () => {
    const geoJSON = jest.spyOn(L, 'geoJSON').mockImplementation(() => ({ addTo: jest.fn() }));
    const service = new GeoJsonRenderService({}, { states: {} }, [new GeoJsonLayerConfig({ entity: 'sensor.a', fill_color: '#00ff00' })]);
    service.setup();
    const style = geoJSON.mock.lastCall[1].style;

    expect(style({ type: 'Feature', properties: { stroke: '#006400' }, geometry: { type: 'Polygon' } }).fillColor).toBe('#006400');
    expect(style({ type: 'Feature', properties: {}, geometry: { type: 'Polygon' } }).fillColor).toBe('#00ff00');
    geoJSON.mockRestore();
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

  it('auto-decodes Strava/Google encoded polylines from entity attributes (#108)', () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const polyline = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
    const hass = {
      states: {
        'sensor.strava_last_ride': {
          state: 'Morning Run',
          attributes: {
            summary_polyline: polyline,
          },
        },
      },
    };
    const service = new GeoJsonRenderService({}, hass, [
      new GeoJsonLayerConfig({ entity: 'sensor.strava_last_ride', color: '#FC4C02' }),
    ]);

    service.setup();
    service.render(hass);

    expect(layer.addData).toHaveBeenCalledWith({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [-120.2, 38.5],
          [-120.95, 40.7],
          [-126.453, 43.252],
        ],
      },
      properties: {},
    });
  });

  it('supports explicit format: polyline from entity state, nested attributes, precision 6, and arrays (#108)', () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const hass = {
      states: {
        'sensor.polyline_state': {
          state: '??A@',
          attributes: {},
        },
      },
    };
    const service = new GeoJsonRenderService({}, hass, [
      new GeoJsonLayerConfig({
        entity: 'sensor.polyline_state',
        format: 'polyline',
        precision: 6,
      }),
    ]);

    service.setup();
    service.render(hass);

    expect(layer.addData).toHaveBeenCalledWith({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [-0.000001, 0.000001],
        ],
      },
      properties: {},
    });

    // MultiLineString from array of polyline strings
    const multi = service._normalizeGeoJson(['_p~iF~ps|U_ulLnnqC_mqNvxq`@', '_p~iF~ps|U_ulLnnqC_mqNvxq`@']);
    expect(multi.geometry.type).toBe('MultiLineString');
    expect(multi.geometry.coordinates).toHaveLength(2);

    // Explicit geojson format rejects polyline strings
    expect(service._normalizeGeoJson('_p~iF~ps|U_ulLnnqC_mqNvxq`@', { format: 'geojson' })).toBeNull();
  });

  it('fetches raw encoded polyline text when format: polyline is used with url (#108)', async () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: jest.fn().mockResolvedValue('_p~iF~ps|U_ulLnnqC_mqNvxq`@\n'),
    });

    try {
      const service = new GeoJsonRenderService({}, { states: {} }, [
        new GeoJsonLayerConfig({ url: '/local/ride.polyline', format: 'polyline' }),
      ]);
      service.setup();
      service.render({ states: {} });
      await new Promise((r) => setTimeout(r, 0));

      expect(layer.addData).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'Feature',
          geometry: expect.objectContaining({
            type: 'LineString',
            coordinates: [
              [-120.2, 38.5],
              [-120.95, 40.7],
              [-126.453, 43.252],
            ],
          }),
        })
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('resolves templated GeoJSON URLs via urlResolver and re-fetches on template updates (#134)', async () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const geo1 = { type: 'Point', coordinates: [1, 2] };
    const geo2 = { type: 'Point', coordinates: [3, 4] };
    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: jest.fn().mockResolvedValue(geo1) })
      .mockResolvedValueOnce({ ok: true, json: jest.fn().mockResolvedValue(geo2) });

    let registeredProxy = null;
    const urlResolver = {
      resolveUrl: jest.fn(() => '/local/route_1.geojson'),
      registerLayer: jest.fn((proxy) => { registeredProxy = proxy; }),
      deregisterLayer: jest.fn(),
    };

    try {
      const service = new GeoJsonRenderService(
        {},
        { states: {} },
        [new GeoJsonLayerConfig({ url: "/local/{{ states('sensor.route') }}.geojson" })],
        urlResolver
      );
      service.setup();
      service.render({ states: {} });
      await new Promise((r) => setTimeout(r, 0));

      expect(globalThis.fetch).toHaveBeenCalledWith('/local/route_1.geojson', expect.any(Object));
      expect(layer.addData).toHaveBeenCalledWith(geo1);

      // Simulate template update
      registeredProxy.setUrl('/local/route_2.geojson');
      await new Promise((r) => setTimeout(r, 0));

      expect(globalThis.fetch).toHaveBeenCalledWith('/local/route_2.geojson', expect.any(Object));
      expect(layer.addData).toHaveBeenLastCalledWith(geo2);

      service.cleanup();
      expect(urlResolver.deregisterLayer).toHaveBeenCalledWith(registeredProxy);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('skips fetching an unrendered full Jinja2 GeoJSON URL until render_template resolves it (#134)', async () => {
    const layer = { addTo: jest.fn(), clearLayers: jest.fn(), addData: jest.fn(), remove: jest.fn() };
    jest.spyOn(L, 'geoJSON').mockReturnValue(layer);
    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ type: 'Point', coordinates: [5, 6] }),
    });

    const templateUrl = "/local/{% if is_state('sensor.x', 'on') %}a{% else %}b{% endif %}.geojson";
    let registeredProxy = null;
    const urlResolver = {
      resolveUrl: jest.fn((u) => u),
      registerLayer: jest.fn((proxy) => { registeredProxy = proxy; }),
      deregisterLayer: jest.fn(),
    };

    try {
      const service = new GeoJsonRenderService(
        {},
        { states: {} },
        [new GeoJsonLayerConfig({ url: templateUrl })],
        urlResolver
      );
      service.setup();
      service.render({ states: {} });
      await new Promise((r) => setTimeout(r, 0));

      expect(globalThis.fetch).not.toHaveBeenCalled();

      registeredProxy.setUrl('/local/a.geojson');
      await new Promise((r) => setTimeout(r, 0));
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expect(globalThis.fetch).toHaveBeenCalledWith('/local/a.geojson', expect.any(Object));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
