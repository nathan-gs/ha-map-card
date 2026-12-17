import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';

/**
 * Inline @mapbox/mapbox-gl-rtl-text as a string export so MapLibre GL can
 * lazily load it from a same-origin blob URL with zero external CDN requests (#282).
 */
function inlineRtlTextPlugin() {
  return {
    name: 'inline-rtl-text-plugin',
    load(id) {
      if (/[/\\]src[/\\]leaflet[/\\]rtlTextPluginSource\.js$/.test(id)) {
        const pluginPath = resolve('node_modules/@mapbox/mapbox-gl-rtl-text/dist/mapbox-gl-rtl-text.js');
        const source = readFileSync(pluginPath, 'utf8');
        return `export default ${JSON.stringify(source)};`;
      }
      return null;
    },
  };
}

/**
 * leaflet.markercluster@1.5.3 references global `L` at both load time and
 * runtime (e.g. `return new L.MarkerClusterGroup(options)`). Because
 * src/index.js calls `L.noConflict()` to avoid clobbering Home Assistant's
 * window.L (#161), `window.L` may be undefined or a different Leaflet
 * instance at runtime (#275). Bind `L` lexically to the bundled `leaflet`
 * module so markercluster always uses our Leaflet instance.
 */
function bindMarkerClusterLeaflet() {
  return {
    name: 'bind-markercluster-leaflet',
    transform(code, id) {
      if (/[/\\]leaflet\.markercluster[/\\].*\.js$/.test(id)) {
        return {
          code: `var L = require('leaflet');\n${code}`,
          map: null,
        };
      }
      return null;
    },
  };
}

export default {
  input: 'src/index.js',
  output: {
    file: 'dist/map-card.js',
    format: 'cjs'
  },
  plugins: [inlineRtlTextPlugin(), nodeResolve(), bindMarkerClusterLeaflet(), commonjs()]
};