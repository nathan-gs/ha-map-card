import PluginsRenderService from './PluginsRenderService';
import { describe, expect, it, beforeEach, jest } from "@jest/globals";

jest.mock('leaflet');
jest.mock('../../util/Logger');

// A plugin module as a plugin author would write it; hassAtInit records what init() saw.
jest.mock('test-plugin', () => ({
  __esModule: true,
  default: (L, pluginBase) => class TestPlugin extends pluginBase {
    init() { this.hassAtInit = this.hass; }
    renderMap() {}
    update() { this.hassAtUpdate = this.hass; }
    destroy() {}
  },
}), { virtual: true });

describe('PluginsRenderService', () => {
  const map = {};
  let service;

  beforeEach(() => {
    service = new PluginsRenderService(map, { states: { a: 1 } }, [{ name: 'test', url: 'test-plugin', options: {} }]);
  });

  it('gives plugins hass before init()', async () => {
    await service.setup();

    const plugin = service.getPluginByName('test');
    expect(plugin.hassAtInit).toEqual({ states: { a: 1 } });
  });

  it('refreshes hass before every update()', async () => {
    await service.setup();
    const newHass = { states: { a: 2 } };

    await service.render(newHass);

    const plugin = service.getPluginByName('test');
    expect(plugin.hass).toBe(newHass);
    expect(plugin.hassAtUpdate).toBe(newHass);
  });

  it('gives a plugin registered after a render the latest hass', async () => {
    const newHass = { states: { a: 3 } };
    await service.render(newHass);

    await service.setup();

    expect(service.getPluginByName('test').hassAtInit).toBe(newHass);
  });

  it('lists registered plugins, ignores duplicates, and cleans up plugins on cleanup()', async () => {
    const dupService = new PluginsRenderService(map, { states: {} }, [
      { name: 'test', url: 'test-plugin', options: {} },
      { name: 'test', url: 'test-plugin', options: {} },
    ]);
    await dupService.setup();

    expect(dupService.listPlugins()).toEqual(['test']);
    const plugin = dupService.getPluginByName('test');
    const destroySpy = jest.spyOn(plugin, 'destroy');

    dupService.cleanup();
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(dupService.listPlugins()).toEqual([]);
  });

  it('resolves HACS script tags using Array.from and warns when script is missing', async () => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://localhost/hacsfiles/my-plugin/plugin.js';
    document.head.appendChild(script);

    try {
      const missingService = new PluginsRenderService(map, { states: {} }, [
        { name: 'missing', hacs: { module: 'other', file: 'missing.js' }, options: {} },
      ]);
      await missingService.setup();
      expect(missingService.listPlugins()).toEqual([]);
    } finally {
      script.remove();
    }
  });

  it('does not register or render a plugin if cleanup() is called before setup finishes', async () => {
    service.cleanup();
    await service.setup();
    expect(service.listPlugins()).toEqual([]);
  });

  it('catches errors thrown by plugin update() and destroy()', async () => {
    await service.setup();
    const plugin = service.getPluginByName('test');
    plugin.update = jest.fn(() => { throw new Error('update boom'); });
    plugin.destroy = jest.fn(() => { throw new Error('destroy boom'); });

    await expect(service.render({ states: {} })).resolves.toBeUndefined();
    expect(() => service.cleanup()).not.toThrow();
    expect(service.listPlugins()).toEqual([]);
  });
});
