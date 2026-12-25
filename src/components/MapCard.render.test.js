/* global require */
import { jest, describe, beforeEach, afterEach, it, expect } from '@jest/globals';
import { render } from 'lit';
import MapCard from './MapCard.js';
import HaMapUtilities from '../util/HaMapUtilities.js';

jest.mock('leaflet');
// These tests look at the DOM that render() produces, so the templates go
// through the real lit-html. It ships as ES modules only and the repo's
// .babelrc does not reach into node_modules, so it is compiled here; only its
// export statement needs it, hence the current-Node target.
jest.mock('lit', () => {
  const { transformFileSync } = require('@babel/core');
  const { code } = transformFileSync(require.resolve('lit-html'), {
    babelrc: false,
    configFile: false,
    presets: [['@babel/preset-env', { modules: 'commonjs', targets: { node: 'current' } }]],
  });
  const litHtml = {};
  new Function('exports', code)(litHtml);
  return {
    LitElement: class LitElement {
      static get properties() { return {}; }
      static get styles() { return ''; }
      requestUpdate() {}
      connectedCallback() {}
    },
    html: litHtml.html,
    nothing: litHtml.nothing,
    render: litHtml.render,
    css: (strings) => strings.join('')
  };
});
jest.mock('../util/Logger.js');

describe('MapCard render', () => {
  let card;
  let container;

  beforeEach(() => {
    card = new MapCard();
    // The mocked LitElement is not a DOM node; these cases are an attached card.
    card.isConnected = true;
    card.setup = jest.fn();
    card.requestUpdate = jest.fn();
    card.shadowRoot = { querySelector: jest.fn() };
    card.hass = { states: {}, themes: { darkMode: false } };
    container = document.createElement('div');
  });

  const configure = (config = {}) => {
    card.setConfig({ x: 51.2, y: 3.6, ...config });
    card.setupNeeded = false;
  };

  // A card whose map is set up: render() syncs the map and asks it which layers are shown.
  const attachMap = (map = {}) => {
    card.map = { hasLayer: jest.fn(() => false), ...map };
    card.pluginsRenderService = { render: jest.fn() };
    card.tileLayersService = { render: jest.fn(), layerButtons: [] };
    card.geoJsonRenderService = { render: jest.fn() };
    card.entitiesRenderService = { render: jest.fn() };
    card.initialViewRenderService = { render: jest.fn() };
  };

  // LitElement renders into its shadow root with itself as host; the host is
  // what @click handlers get as `this`.
  const renderButtons = () => {
    render(card.render(), container, { host: card });
    return Array.from(container.querySelector('#map').children);
  };

  const attributesOf = (el) =>
    Object.fromEntries(el.getAttributeNames().map((name) => [name, el.getAttribute(name)]));

  // Every attribute of the button, plus the icon it shows.
  const summarize = (button) => ({
    ...attributesOf(button),
    haIcon: button.querySelector('ha-icon').getAttribute('icon'),
  });

  const style = (top, { color = '#000000', side = 'left' } = {}) =>
    `color:${color}; position: absolute; top: ${top}px; ${side}: 3px; z-index: 1;`;

  describe('map buttons', () => {
    const radar = { name: 'radar' };
    const traffic = { name: 'traffic' };
    const layerButtons = () => [
      { label: 'Radar', icon: 'mdi:radar', iconOff: null, layer: radar },
      { label: 'Traffic', icon: 'mdi:car', iconOff: 'mdi:car-off', layer: traffic },
    ];

    it('renders only Reset focus by default, as a child of #map', () => {
      configure();

      const buttons = renderButtons();

      expect(buttons).toHaveLength(1);
      expect(buttons[0].localName).toBe('ha-icon-button');
      expect(attributesOf(buttons[0])).toEqual({
        part: 'button',
        label: 'Reset focus',
        style: 'color:#000000; position: absolute; top: 75px; left: 3px; z-index: 1;',
        tabindex: '0',
      });
      expect(buttons[0].children).toHaveLength(1);
      expect(buttons[0].firstElementChild.localName).toBe('ha-icon');
      expect(attributesOf(buttons[0].firstElementChild)).toEqual({ icon: 'mdi:image-filter-center-focus' });
    });

    it('stacks the grouping, focus-history, follow and layer buttons below it, 40px apart', () => {
      configure({ cluster_markers: true, focus_history_toggle: true, focus_follow: 'contains' });
      attachMap();
      card.tileLayersService.layerButtons = layerButtons();

      // title, class and aria-pressed are only on the buttons listed with them here.
      expect(renderButtons().map(summarize)).toEqual([
        { part: 'button', label: 'Reset focus', style: style(75), tabindex: '0', haIcon: 'mdi:image-filter-center-focus' },
        { part: 'button', label: 'Toggle grouping', style: style(115), tabindex: '0', haIcon: 'mdi:group' },
        {
          part: 'button',
          class: 'focus-history-toggle',
          label: 'Focus on entities only',
          title: 'Focus on entities only',
          style: style(155),
          tabindex: '0',
          haIcon: 'mdi:map-marker-multiple',
        },
        { part: 'button', label: 'Pause auto-fit', title: 'Pause auto-fit', style: style(195), tabindex: '0', haIcon: 'mdi:pause' },
        {
          part: 'button',
          class: 'layer-button',
          label: 'Show Radar',
          title: 'Radar',
          'aria-pressed': 'false',
          style: style(235),
          tabindex: '0',
          haIcon: 'mdi:radar',
        },
        {
          part: 'button',
          class: 'layer-button',
          label: 'Show Traffic',
          title: 'Traffic',
          'aria-pressed': 'false',
          style: style(275),
          tabindex: '0',
          haIcon: 'mdi:car-off',
        },
      ]);
    });

    it('leaves no gap for buttons that are not shown', () => {
      configure({ focus_follow: 'refocus' });
      attachMap();
      card.tileLayersService.layerButtons = layerButtons().slice(0, 1);

      expect(renderButtons().map((button) => [button.getAttribute('label'), button.getAttribute('style')])).toEqual([
        ['Reset focus', style(75)],
        ['Pause auto-fit', style(115)],
        ['Show Radar', style(155)],
      ]);
    });

    it('moves the stack up when the zoom control is off', () => {
      configure({ cluster_markers: true, map_options: { zoomControl: false } });
      attachMap();
      card.tileLayersService.layerButtons = layerButtons().slice(0, 1);

      expect(renderButtons().map((button) => [button.getAttribute('label'), button.getAttribute('style')])).toEqual([
        ['Reset focus', style(11)],
        ['Toggle grouping', style(51)],
        ['Show Radar', style(91)],
      ]);
    });

    it('labels the focus-history button after what the fit includes', () => {
      configure({ focus_history_toggle: true, focus_include_history: true });

      expect(summarize(renderButtons()[1])).toEqual({
        part: 'button',
        class: 'focus-history-toggle',
        label: 'Focus on entities and history',
        title: 'Focus on entities and history',
        style: style(115),
        tabindex: '0',
        haIcon: 'mdi:map-marker-path',
      });
    });

    it('turns the follow button into a resume button while auto-fit is paused', () => {
      configure({ focus_follow: 'contains' });
      attachMap();
      expect(summarize(renderButtons()[1])).toMatchObject({ label: 'Pause auto-fit', title: 'Pause auto-fit', haIcon: 'mdi:pause' });

      card.entitiesRenderService.isFollowManuallyPaused = true;

      expect(summarize(renderButtons()[1])).toEqual({
        part: 'button',
        label: 'Resume auto-fit',
        title: 'Resume auto-fit',
        style: style(115),
        tabindex: '0',
        haIcon: 'mdi:play',
      });
    });

    it('shows a shown layer by colour with one icon, and by icon with an icon per state', () => {
      configure();
      attachMap({ hasLayer: jest.fn(() => true) });
      card.tileLayersService.layerButtons = layerButtons();

      expect(renderButtons().slice(1).map(summarize)).toEqual([
        {
          part: 'button',
          class: 'layer-button',
          label: 'Hide Radar',
          title: 'Radar',
          'aria-pressed': 'true',
          style: 'color:var(--primary-color); position: absolute; top: 115px; left: 3px; z-index: 1;',
          tabindex: '0',
          haIcon: 'mdi:radar',
        },
        {
          part: 'button',
          class: 'layer-button',
          label: 'Hide Traffic',
          title: 'Traffic',
          'aria-pressed': 'true',
          style: style(155),
          tabindex: '0',
          haIcon: 'mdi:car',
        },
      ]);
      expect(card.map.hasLayer.mock.calls).toEqual([[radar], [traffic]]);
    });

    it('uses white icons on a dark map, except for a highlighted layer', () => {
      configure({ cluster_markers: true, theme_mode: 'dark' });
      attachMap({ hasLayer: jest.fn((layer) => layer === radar) });
      card.tileLayersService.layerButtons = layerButtons();

      expect(renderButtons().map((button) => button.getAttribute('style'))).toEqual([
        'color:#ffffff; position: absolute; top: 75px; left: 3px; z-index: 1;',
        style(115, { color: '#ffffff' }),
        style(155, { color: 'var(--primary-color)' }),
        style(195, { color: '#ffffff' }),
      ]);
    });

    it('puts the buttons on the right in RTL', () => {
      configure({ cluster_markers: true });
      card.hass = { ...card.hass, language: 'he', translationMetadata: { translations: { he: { isRTL: true } } } };

      expect(renderButtons().map((button) => button.getAttribute('style'))).toEqual([
        'color:#000000; position: absolute; top: 75px; right: 3px; z-index: 1;',
        style(115, { side: 'right' }),
      ]);
      expect(attributesOf(container.querySelector('#mapContainer'))).toMatchObject({ dir: 'rtl', class: 'rtl' });
    });

    it('runs each button\'s click handler on the card', () => {
      configure({ cluster_markers: true, focus_history_toggle: true, focus_follow: 'contains' });
      attachMap();
      card.tileLayersService.layerButtons = layerButtons();
      card.tileLayersService.toggleLayer = jest.fn();
      card.initialViewRenderService.setup = jest.fn();
      card.entitiesRenderService.toggleClustering = jest.fn();
      card.entitiesRenderService.toggleFollowPause = jest.fn();
      card.spreadMarkersService = { update: jest.fn() };
      const [reset, grouping, focusHistory, follow, radarButton, trafficButton] = renderButtons();
      card.spreadMarkersService.update.mockClear();

      reset.click();
      expect(card.initialViewRenderService.setup).toHaveBeenCalledTimes(1);

      grouping.click();
      expect(card.entitiesRenderService.toggleClustering).toHaveBeenCalledTimes(1);
      expect(card.spreadMarkersService.update).toHaveBeenCalledTimes(1);

      focusHistory.click();
      expect(card._config.focusFollow.includeHistory).toBe(true);
      expect(card.requestUpdate).toHaveBeenCalledTimes(1);
      expect(card.initialViewRenderService.setup).toHaveBeenCalledTimes(2);

      follow.click();
      expect(card.entitiesRenderService.toggleFollowPause).toHaveBeenCalledTimes(1);
      expect(card.requestUpdate).toHaveBeenCalledTimes(2);

      trafficButton.click();
      radarButton.click();
      expect(card.tileLayersService.toggleLayer.mock.calls).toEqual([[traffic], [radar]]);
    });

    it('leaves nothing behind when a later render shows fewer buttons', () => {
      configure({ cluster_markers: true, focus_history_toggle: true, focus_follow: 'contains' });
      attachMap({ hasLayer: jest.fn(() => true) });
      card.tileLayersService.layerButtons = layerButtons();
      expect(renderButtons()).toHaveLength(6);

      configure({ cluster_markers: true });
      card.tileLayersService.layerButtons = [];

      expect(renderButtons().map(summarize)).toEqual([
        { part: 'button', label: 'Reset focus', style: style(75), tabindex: '0', haIcon: 'mdi:image-filter-center-focus' },
        { part: 'button', label: 'Toggle grouping', style: style(115), tabindex: '0', haIcon: 'mdi:group' },
      ]);
    });

    it('adds layer buttons that appear after the first render', () => {
      configure({ focus_follow: 'contains' });
      expect(renderButtons()).toHaveLength(2);

      attachMap();
      card.tileLayersService.layerButtons = layerButtons().slice(0, 1);

      expect(renderButtons().map((button) => [button.getAttribute('label'), button.getAttribute('style')])).toEqual([
        ['Reset focus', style(75)],
        ['Pause auto-fit', style(115)],
        ['Show Radar', style(155)],
      ]);
    });
  });

  describe('map sync', () => {
    let calls;
    const track = (name) => jest.fn(() => { calls.push(name); });

    beforeEach(() => {
      calls = [];
      configure({ theme_mode: 'dark' });
      card.hass = { ...card.hass, language: 'he', translationMetadata: { translations: { he: { isRTL: true } } } };
      card.shadowRoot.querySelector.mockReturnValue({ classList: { toggle: jest.fn((name) => { calls.push(`class ${name}`); }) } });
      card.map = { zoomControl: { setPosition: track('zoomControl.setPosition') } };
      card.baseLayer = { setDarkMode: track('baseLayer.setDarkMode') };
      card.pluginsRenderService = { render: track('plugins.render') };
      card.tileLayersService = {
        render: track('tileLayers.render'),
        setDarkMode: track('tileLayers.setDarkMode'),
        setRtl: track('tileLayers.setRtl'),
      };
      card.geoJsonRenderService = { render: track('geoJson.render') };
      card.entitiesRenderService = { render: track('entities.render'), setDarkMode: track('entities.setDarkMode') };
      card.spreadMarkersService = { update: track('spreadMarkers.update') };
      card.initialViewRenderService = { render: track('initialView.render') };
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    const serviceRenders = [
      'plugins.render',
      'tileLayers.render',
      'geoJson.render',
      'entities.render',
      'spreadMarkers.update',
      'initialView.render',
    ];

    it('syncs dark mode, then RTL, then renders the services, in that order', () => {
      card.render();

      expect(calls).toEqual([
        'class dark',
        'class light',
        'baseLayer.setDarkMode',
        'tileLayers.setDarkMode',
        'entities.setDarkMode',
        'class rtl',
        'zoomControl.setPosition',
        'tileLayers.setRtl',
        ...serviceRenders,
      ]);
      expect(card.baseLayer.setDarkMode).toHaveBeenCalledWith(true);
      expect(card.tileLayersService.setDarkMode).toHaveBeenCalledWith(true);
      expect(card.entitiesRenderService.setDarkMode).toHaveBeenCalledWith(true);
      expect(card.map.zoomControl.setPosition).toHaveBeenCalledWith('topright');
      expect(card.tileLayersService.setRtl).toHaveBeenCalledWith(true);
      expect(card.pluginsRenderService.render).toHaveBeenCalledWith(card.hass);
      expect(card.tileLayersService.render).toHaveBeenCalledWith();
      expect(card.geoJsonRenderService.render).toHaveBeenCalledWith(card.hass);
      expect(card.entitiesRenderService.render).toHaveBeenCalledWith(card.hass);
      expect(card.initialViewRenderService.render).toHaveBeenCalledWith(card.hass);
    });

    it('only renders the services again when dark mode and RTL are unchanged', () => {
      card.render();
      calls.length = 0;

      card.render();

      expect(calls).toEqual(serviceRenders);
    });

    it('leaves the map alone while it is zooming, and still renders the buttons', () => {
      card.map._animatingZoom = true;
      expect(renderButtons()).toHaveLength(1);
      expect(calls).toEqual([]);

      card.map._animatingZoom = false;
      card.map.touchZoom = { _zooming: true };
      expect(renderButtons()).toHaveLength(1);
      expect(calls).toEqual([]);
    });

    it('clears the error banners once a render goes through without an error', () => {
      const removeWarning = jest.spyOn(HaMapUtilities, 'removeWarningOnMap').mockImplementation(() => { calls.push('removeWarning'); });
      card.hasError = true;
      card.hadError = true;

      card.render();
      expect(removeWarning).not.toHaveBeenCalled();
      expect(card.hadError).toBe(true);

      card.hasError = false;
      calls.length = 0;
      card.render();
      expect(calls).toEqual([...serviceRenders, 'removeWarning', 'removeWarning']);
      expect(removeWarning.mock.calls).toEqual([
        [card.map, 'Error found, check Console'],
        [card.map, 'Error found in first run, check Console'],
      ]);
      expect(card.hadError).toBe(false);

      card.render();
      expect(removeWarning).toHaveBeenCalledTimes(2);
    });
  });
});
