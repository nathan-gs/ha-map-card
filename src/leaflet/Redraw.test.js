import Logger from '../util/Logger';
import { redraw } from './Redraw';
import {describe, expect, it, jest} from "@jest/globals";

jest.mock('../util/Logger.js');

describe('Tile Layer Refresh Functions', () => {


  describe('redraw', () => {
    it('should handle when map is not loaded', () => {
      const mockLayer = {
        _map: null,
        getTileUrl: jest.fn(),
      };

      redraw(mockLayer);

      expect(Logger.debug).toHaveBeenCalledWith('[TileLayer.Redraw]: Map not (yet) loaded, skipping refresh');
    });

    it('should refresh tiles when map is loaded', () => {
      const mockLayer = {
        _map: {
          _fadeAnimated: true,
        },
        _tiles: {
          '0': {
            current: true,
            active: true,
            el: { src: 'old-url.jpg' },
            coords: { x: 0, y: 0, z: 0 },
          },
        },
        getTileUrl: jest.fn(() => 'new-url.jpg'),
      };

      redraw(mockLayer);

      expect(Logger.debug).toHaveBeenCalledWith('[TileLayer.Redraw]: Refreshing tiles');
      expect(mockLayer._map._fadeAnimated).toBe(false);
      expect(mockLayer.getTileUrl).toHaveBeenCalledWith({ x: 0, y: 0, z: 0 });      

    });

    it('should give a tile that is still loading its new URL right away', () => {
      const tile = (current) => ({ current, active: false, el: { src: 'old-url.jpg' }, coords: { x: 0, y: 0, z: 0 } });
      const mockLayer = {
        _map: { _fadeAnimated: false },
        _tiles: { loading: tile(true), otherZoom: tile(false) },
        getTileUrl: jest.fn(() => 'new-url.jpg'),
      };

      redraw(mockLayer);
      expect(mockLayer._tiles.loading.el.src).toBe('new-url.jpg');
      expect(mockLayer._tiles.otherZoom.el.src).toBe('old-url.jpg');
    });

    it('should not refresh if tile URL hasn\'t changed', () => {
      const mockLayer = {
        _map: {
          _fadeAnimated: true,
        },
        _tiles: {
          '0': {
            current: true,
            active: true,
            el: { src: 'same-url.jpg' },
            coords: { x: 0, y: 0, z: 0 },
          },
        },
        getTileUrl: jest.fn(() => 'same-url.jpg'),
      };

      redraw(mockLayer);
      expect(mockLayer._tiles['0'].el.src).toBe('same-url.jpg');

    });

    it('should update tile src on image onload and restore _fadeAnimated after 5s', () => {
      jest.useFakeTimers();
      const origImage = globalThis.Image;
      let createdImg;
      globalThis.Image = class {
        constructor() { createdImg = this; }
      };

      try {
        const mockLayer = {
          _map: { _fadeAnimated: true },
          _tiles: {
            '0': {
              current: true,
              active: true,
              el: { src: 'old-url.jpg' },
              coords: { x: 1, y: 2, z: 3 },
            },
          },
          getTileUrl: jest.fn(() => 'new-url.jpg'),
        };

        redraw(mockLayer);
        expect(mockLayer._map._fadeAnimated).toBe(false);
        expect(createdImg.src).toBe('new-url.jpg');

        createdImg.onload();
        jest.advanceTimersByTime(5000);
        expect(mockLayer._map._fadeAnimated).toBe(true);
      } finally {
        globalThis.Image = origImage;
        jest.useRealTimers();
      }
    });
  });
});