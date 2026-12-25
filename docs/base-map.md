---
title: Base map
description: Choose the base map of custom:map-card, from Home Assistant's vector map and its style presets to raster tiles, zoom limits and non-geographic maps.
section: Configuration
nav_order: 12
---
# Base map

The base map is the bottom layer of the card. It is either a vector map drawn with MapLibre GL, the default, or a raster tile layer. Overlays on top of it are covered in [Layers](layers.md).

## Vector styles

By default (when `tile_layer_url` is not set), the card uses Home Assistant's native OpenStreetMap vector map (`/static/map/light.json` and `/static/map/dark.json`, available in Home Assistant 2026.9+) rendered via MapLibre GL. On devices without WebGL2, on older Home Assistant versions, or if a WebGL context is lost, it automatically falls back to OpenStreetMap raster tiles (`tile_layer_url`).

You can also point `vector_style` at your own MapLibre/MVT style JSON (e.g., self-hosted Protomaps):

```yaml
type: custom:map-card
vector_style:
  light: https://styles.mydomain.xyz/light.json
  dark: https://styles.mydomain.xyz/dark.json
entities:
  - zone.home
```

Or use a single style URL (supports `{{ states('...') }}` entity lookups), or disable vector tiles to use the default OpenStreetMap raster tiles:

```yaml
type: custom:map-card
vector_style: false
entities:
  - zone.home
```

## Style presets and recoloring

Customize the vector map appearance using `map_style` (matching Home Assistant's official map card syntax, and also composable on top of custom `vector_style` URLs):

- **Presets**: `default`, `colorful`, `natural`, `muted`, `gray`, `toner`, `neon` (`neon` is dark-only regardless of `theme_mode`).
- **Custom object**: `{ base, colors, colors_dark, recolor, layers, text }` supporting both `snake_case` and `camelCase` keys.

```yaml
type: custom:map-card
map_style: neon
entities:
  - zone.home
```

```yaml
type: custom:map-card
map_style:
  base: muted
  colors:
    water: "#3b82f6"
    road_motorway: "#f97316"
  colors_dark:
    water: "#1e3a8a"
  recolor:
    saturate: -0.3
    contrast: 1.1
  layers:
    building: false
    poi: 16
  text:
    transform: uppercase
    halo_width: 2
entities:
  - zone.home
```

## External vector servers and API tokens

Home Assistant's built-in `X-Map-Tiles-Token` is **only** sent to your own Home Assistant instance's `/api/map_tiles/` proxy and is never sent to external hosts.

If your external vector tile provider (e.g., MapTiler, Protomaps, Stadia, or a self-hosted server) requires an API key or token:

1. **Pass the token in the style URL** (inline or via a Home Assistant helper/sensor using `{{ states('...') }}` so you don't repeat the key across cards):

```yaml
type: custom:map-card
vector_style: https://api.maptiler.com/maps/streets-v2/style.json?key={{ states('input_text.maptiler_key') }}
entities:
  - zone.home
```

2. **Tile / glyph / sprite URLs inside the style JSON**: For self-hosted styles (e.g., Protomaps), include any required `?key=` or `?token=` query parameter on the `sources.*.tiles` / `sources.*.url` entries in your style JSON (or host the style JSON locally under `/local/` with the token embedded in its source URLs). Make sure your external tile server sends CORS headers (`Access-Control-Allow-Origin`) for your Home Assistant origin.

## Raster tiles

Set `tile_layer_url` to use a raster tile server as the base map. This turns the default vector map off. `tile_layer_attribution` sets the attribution and `tile_layer_options` passes [TileLayer options](https://leafletjs.com/reference.html#tilelayer) to Leaflet. The URL and the attribution support [templates](templates.md).

```yaml
type: custom:map-card
tile_layer_url: 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'
tile_layer_attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, &copy; <a href="https://carto.com/attributions">CARTO</a>'
entities:
  - zone.home
```

The [leaflet-extras](https://github.com/leaflet-extras/leaflet-providers) has a nice list of available [tile layer providers](https://leaflet-extras.github.io/leaflet-providers/preview/).

## Zoom and maxZoom

By default, the map and tile layers use `maxZoom: 20` (matching Home Assistant's built-in map, or higher if `zoom` is set higher), and the default OpenStreetMap raster fallback sets `maxNativeZoom: 19` so zooming past 19 upscales smoothly instead of returning blank/404 tiles. Setting `map_options.maxZoom` (or `tile_layer_options.maxZoom`) automatically aligns `maxZoom` across the map, vector base layer, and `tile_layers`:

```yaml
type: custom:map-card
map_options:
  maxZoom: 22
```

## OpenStreetMap and referrerPolicy

OpenStreetMap tile servers may block tile requests that lack a valid `Referer` header. By default, `referrerPolicy` is set to `"origin-when-cross-origin"`, which ensures the browser sends the origin with cross-origin tile requests as required by OSM's [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/). You can override this if needed:

```
type: custom:map-card
tile_layer_options:
  referrerPolicy: "no-referrer"
```

## Dark and light mode

`theme_mode` is `auto` by default and follows the Home Assistant theme. Set it to `light` or `dark` to fix it.

In dark mode the card darkens raster tiles with a CSS filter. For imagery such as satellite photos, turn that off per layer with [`dark_mode_filter: false`](layers.md#tile-and-wms-layers).

## Non-geographic maps

For non-geographic maps, set `map_options.crs` to `simple`. The card will translate that into Leaflet's `L.CRS.Simple`, so you can use image/floor-plan style coordinates and pair them with entity `fixed_x` / `fixed_y` values.

```yaml
type: custom:map-card
x: 0
y: 0
zoom: 0
map_options:
  crs: simple
  minZoom: -5
tile_layer_url: ""
entities:
  - entity: sensor.room_temperature
    fixed_x: 320
    fixed_y: 180
```
